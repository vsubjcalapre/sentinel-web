import { timingSafeEqual } from 'node:crypto'

const API_PROXY_HEADER = 'x-code-name-api-proxy-key'
const WEB_PROXY_HEADER = 'x-code-name-web-proxy-key'
const ALLOWED_METHOD_PATHS = new Set(['GET /api/health'])
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])
const INCOMING_KEY_HEADERS = new Set([
  API_PROXY_HEADER,
  WEB_PROXY_HEADER,
  'api-key',
  'apikey',
  'x-api-key',
])

export type ApiProxyOptions = {
  apiBase: string
  apiProxyKey: string
  webProxyKey: string
  method: string
  path: string
  headers: Record<string, string | string[] | undefined>
  clientIp: string
  fetchImpl?: typeof fetch
}

export type ApiProxyResult =
  | { kind: 'redirect' }
  | { kind: 'response'; status: number; data: unknown }

const backendUnavailable = (): ApiProxyResult => ({
  kind: 'response',
  status: 502,
  data: {
    data: null,
    feedback: {
      opCode: 'BACKEND_UNAVAILABLE',
      message: 'Back-end unavailable.',
    },
  },
})

function matchesProxyKey(expected: string, actual: string | null): boolean {
  if (actual === null) {
    return false
  }
  const expectedBytes = Buffer.from(expected)
  const actualBytes = Buffer.from(actual)
  return (
    expectedBytes.length === actualBytes.length &&
    timingSafeEqual(expectedBytes, actualBytes)
  )
}

function createForwardHeaders(
  incoming: ApiProxyOptions['headers'],
  webProxyKey: string,
  clientIp: string,
): Headers {
  const headers = new Headers()
  for (const [name, value] of Object.entries(incoming)) {
    if (value !== undefined) {
      headers.set(name, Array.isArray(value) ? value.join(', ') : value)
    }
  }

  const connectionHeaders = (headers.get('connection') || '')
    .split(',')
    .map((header) => header.trim().toLowerCase())
    .filter(Boolean)

  for (const name of HOP_BY_HOP_HEADERS) {
    headers.delete(name)
  }
  for (const name of connectionHeaders) {
    headers.delete(name)
  }
  for (const name of INCOMING_KEY_HEADERS) {
    headers.delete(name)
  }
  headers.delete('origin')
  headers.delete('host')
  headers.delete('content-length')
  headers.delete('x-forwarded-for')
  headers.delete('x-forwarded-host')
  headers.delete('x-forwarded-proto')
  headers.set('x-forwarded-for', clientIp)
  headers.set(WEB_PROXY_HEADER, webProxyKey)
  return headers
}

export async function proxyApiRequest(
  options: ApiProxyOptions,
): Promise<ApiProxyResult> {
  const method = options.method.toUpperCase()
  if (!ALLOWED_METHOD_PATHS.has(`${method} ${options.path}`)) {
    return { kind: 'redirect' }
  }
  if (!options.apiBase || !options.webProxyKey || !options.apiProxyKey) {
    return backendUnavailable()
  }

  const fetchImpl = options.fetchImpl || fetch
  let response: Response
  try {
    response = await fetchImpl(
      new URL(options.path, options.apiBase),
      {
        method,
        headers: createForwardHeaders(
          options.headers,
          options.webProxyKey,
          options.clientIp,
        ),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      },
    )
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException) {
      return backendUnavailable()
    }
    throw error
  }
  const responseKey = response.headers.get(API_PROXY_HEADER)
  if (!matchesProxyKey(options.apiProxyKey, responseKey)) {
    return backendUnavailable()
  }

  try {
    return {
      kind: 'response',
      status: response.status,
      data: await response.json(),
    }
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) {
      return backendUnavailable()
    }
    throw error
  }
}
