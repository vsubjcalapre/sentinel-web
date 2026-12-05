import { describe, expect, it, vi } from 'vitest'
import { proxyApiRequest, type ApiProxyOptions } from '../server/utils/apiProxy'

const WEB_KEY = 'web-proxy-secret'
const API_KEY = 'api-proxy-secret'

function proxyOptions(overrides: Partial<ApiProxyOptions> = {}): ApiProxyOptions {
  return {
    apiBase: 'https://api.example.test',
    apiProxyKey: API_KEY,
    webProxyKey: WEB_KEY,
    method: 'GET',
    path: '/api/health',
    headers: {},
    clientIp: '198.51.100.10',
    ...overrides,
  }
}

function healthResponse(key: string | null, status = 200): Response {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (key !== null) {
    headers.set('X-Code-Name-Api-Proxy-Key', key)
  }
  return new Response(
    JSON.stringify({
      data: { status: 'ok' },
      feedback: { opCode: 'HEALTH_OK', message: 'Service is healthy.' },
    }),
    { status, headers },
  )
}

describe('same-origin API proxy', () => {
  it('forwards only allow-listed calls and replaces sensitive headers', async () => {
    let target: RequestInfo | URL | undefined
    let requestInit: RequestInit | undefined
    const fetchImpl: typeof fetch = async (input, init) => {
      target = input
      requestInit = init
      return healthResponse(API_KEY)
    }

    const result = await proxyApiRequest(
      proxyOptions({
        headers: {
          accept: 'application/json',
          connection: 'keep-alive, x-hop-specific',
          'proxy-connection': 'keep-alive',
          'x-hop-specific': 'discard',
          origin: 'https://untrusted.example',
          host: 'untrusted.example',
          'x-forwarded-for': '203.0.113.200',
          'X-Code-Name-Web-Proxy-Key': 'attacker-web-key',
          'X-Code-Name-Api-Proxy-Key': 'attacker-api-key',
          'x-api-key': 'attacker-api-key',
        },
        fetchImpl,
      }),
    )

    expect(result.kind).toBe('response')
    if (result.kind !== 'response') {
      throw new Error('Expected the allow-listed call to be proxied')
    }
    expect(result.status).toBe(200)
    expect(result.data).toMatchObject({ feedback: { opCode: 'HEALTH_OK' } })
    expect(JSON.stringify(result.data)).not.toContain(API_KEY)
    expect(target).toEqual(new URL('https://api.example.test/api/health'))

    const forwardedHeaders = new Headers(requestInit?.headers)
    expect(forwardedHeaders.get('origin')).toBeNull()
    expect(forwardedHeaders.get('connection')).toBeNull()
    expect(forwardedHeaders.get('proxy-connection')).toBeNull()
    expect(forwardedHeaders.get('x-hop-specific')).toBeNull()
    expect(forwardedHeaders.get('host')).toBeNull()
    expect(forwardedHeaders.get('x-api-key')).toBeNull()
    expect(forwardedHeaders.get('x-code-name-api-proxy-key')).toBeNull()
    expect(forwardedHeaders.get('x-code-name-web-proxy-key')).toBe(WEB_KEY)
    expect(forwardedHeaders.get('x-forwarded-for')).toBe('198.51.100.10')
    expect(requestInit?.redirect).toBe('manual')
  })

  it('forwards allow-listed API bodies and query strings', async () => {
    let target: RequestInfo | URL | undefined
    let requestInit: RequestInit | undefined
    const fetchImpl: typeof fetch = async (input, init) => {
      target = input
      requestInit = init
      return healthResponse(API_KEY)
    }

    await proxyApiRequest(
      proxyOptions({
        method: 'POST',
        path: '/api/sync/observation',
        query: '?since=2026-06-01T00%3A00%3A00Z',
        body: JSON.stringify({ rows: [] }),
        fetchImpl,
      }),
    )

    expect(target).toEqual(
      new URL(
        'https://api.example.test/api/sync/observation?since=2026-06-01T00%3A00%3A00Z',
      ),
    )
    expect(requestInit?.body).toBe(JSON.stringify({ rows: [] }))
  })

  it.each([null, 'wrong-api-key'])(
    'returns the unavailable envelope for a missing or wrong API key (%s)',
    async (responseKey) => {
      const fetchImpl: typeof fetch = async () => healthResponse(responseKey)

      const result = await proxyApiRequest(proxyOptions({ fetchImpl }))

      expect(result).toEqual({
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
    },
  )

  it.each(['webProxyKey', 'apiProxyKey'] as const)(
    'fails closed when %s is missing',
    async (missingKey) => {
      const fetchImpl = vi.fn<typeof fetch>()

      const result = await proxyApiRequest(
        proxyOptions({ [missingKey]: '', fetchImpl }),
      )

      expect(result.kind).toBe('response')
      if (result.kind === 'response') {
        expect(result.status).toBe(502)
        expect(result.data).toMatchObject({
          feedback: { message: 'Back-end unavailable.' },
        })
      }
      expect(fetchImpl).not.toHaveBeenCalled()
    },
  )

  it('passes through a web-proxy denial without converting it to an auth failure', async () => {
    let forwardedWebKey: string | null = null
    const fetchImpl: typeof fetch = async (_input, init) => {
      forwardedWebKey = new Headers(init?.headers).get(
        'X-Code-Name-Web-Proxy-Key',
      )
      return new Response(
        JSON.stringify({
          data: null,
          feedback: {
            opCode: 'WEB_PROXY_FORBIDDEN',
            message: 'This route is available only through the web application.',
          },
        }),
        {
          status: 403,
          headers: { 'X-Code-Name-Api-Proxy-Key': API_KEY },
        },
      )
    }

    const result = await proxyApiRequest(
      proxyOptions({ webProxyKey: 'incorrect-web-key', fetchImpl }),
    )

    expect(forwardedWebKey).toBe('incorrect-web-key')
    expect(result).toMatchObject({
      kind: 'response',
      status: 403,
      data: { feedback: { opCode: 'WEB_PROXY_FORBIDDEN' } },
    })
  })

  it('returns the unavailable envelope when the backend cannot be reached', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new TypeError('backend network detail')
    }

    const result = await proxyApiRequest(proxyOptions({ fetchImpl }))

    expect(result.kind).toBe('response')
    if (result.kind === 'response') {
      expect(result.status).toBe(502)
      expect(result.data).toMatchObject({
        feedback: { message: 'Back-end unavailable.' },
      })
      expect(JSON.stringify(result.data)).not.toContain('backend network detail')
    }
  })

  it.each([
    ['POST', '/api/health'],
    ['GET', '/api/not-allowed'],
    ['GET', '/api/internal/retention/purge'],
    ['GET', '/api/observations/not-a-uuid'],
  ])('redirects disallowed route/method pair %s %s', async (method, path) => {
    const fetchImpl = vi.fn<typeof fetch>()

    const result = await proxyApiRequest(
      proxyOptions({ method, path, fetchImpl }),
    )

    expect(result).toEqual({ kind: 'redirect' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
