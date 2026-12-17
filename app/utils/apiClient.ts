import type { ApiEnvelope, ApiErrorCode, OperationCode } from '~/types/api'

export type ApiMode = 'live' | 'mock'

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export type QueryParams = Record<string, string | number | boolean | null | undefined>

export interface ApiRequestOptions {
  method?: HttpMethod
  query?: QueryParams
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Set to false to omit Authorization header even when a token exists. */
  auth?: boolean
}

export interface ResolvedApiRequest {
  method: HttpMethod
  path: string
  query: Record<string, string>
  headers: Record<string, string>
  body?: unknown
  signal?: AbortSignal
}

export interface MockTransportResponse {
  status: number
  body: unknown
  headers?: Record<string, string>
}

export type ApiTransport = (
  request: ResolvedApiRequest,
) => Promise<MockTransportResponse> | MockTransportResponse

export interface CreateApiClientOptions {
  baseUrl?: string
  mode?: ApiMode
  getAccessToken?: () => string | null | undefined
  fetchImpl?: typeof fetch
  mockTransport?: ApiTransport
  /** Observes every ApiClientError before it is thrown (e.g. CONSENT_REQUIRED redirects). */
  onError?: (error: ApiClientError) => void
}

export class ApiClientError extends Error {
  readonly status: number
  readonly opCode: ApiErrorCode
  readonly raw?: unknown
  readonly retryAfterSeconds: number | null

  constructor(params: {
    status: number
    opCode: ApiErrorCode
    message: string
    raw?: unknown
    retryAfterSeconds?: number | null
  }) {
    super(params.message)
    this.name = 'ApiClientError'
    this.status = params.status
    this.opCode = params.opCode
    this.raw = params.raw
    this.retryAfterSeconds = params.retryAfterSeconds ?? null
  }
}

export interface ApiClient {
  readonly mode: ApiMode
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiEnvelope<T>>
  get<T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>): Promise<ApiEnvelope<T>>
  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ): Promise<ApiEnvelope<T>>
  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ): Promise<ApiEnvelope<T>>
  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ): Promise<ApiEnvelope<T>>
  delete<T>(
    path: string,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ): Promise<ApiEnvelope<T>>
}

function normalizePath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`
}

function normalizeQuery(query?: QueryParams): Record<string, string> {
  const result: Record<string, string> = {}
  if (!query) return result

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    result[key] = String(value)
  }
  return result
}

function buildUrl(baseUrl: string, path: string, query: Record<string, string>): string {
  const trimmedBase = baseUrl.replace(/\/+$/, '')
  const normalizedPath = normalizePath(path)
  const search = new URLSearchParams(query).toString()
  const fullPath = `${trimmedBase}${normalizedPath}`
  return search ? `${fullPath}?${search}` : fullPath
}

export function isApiEnvelope<T = unknown>(value: unknown): value is ApiEnvelope<T> {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (!('data' in record) || !record.feedback || typeof record.feedback !== 'object') {
    return false
  }
  const feedback = record.feedback as Record<string, unknown>
  return typeof feedback.opCode === 'string' && typeof feedback.message === 'string'
}

function parseRetryAfterHeader(value: string | null | undefined): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const parsed = Number.parseInt(trimmed, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function fallbackOpCodeForStatus(status: number): OperationCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST'
    case 401:
      return 'AUTH_REQUIRED'
    case 403:
      return 'FORBIDDEN'
    case 404:
      return 'NOT_FOUND'
    case 405:
      return 'METHOD_NOT_ALLOWED'
    case 413:
      return 'PAYLOAD_TOO_LARGE'
    case 429:
      return 'RATE_LIMITED'
    case 503:
      return 'SERVICE_UNAVAILABLE'
    default:
      return 'INTERNAL_ERROR'
  }
}

export function createApiClient(options: CreateApiClientOptions = {}): ApiClient {
  const mode: ApiMode = options.mode === 'mock' ? 'mock' : 'live'
  const baseUrl = options.baseUrl ?? ''
  const fetchImpl = options.fetchImpl ?? globalThis.fetch

  async function request<T>(
    path: string,
    reqOptions: ApiRequestOptions = {},
  ): Promise<ApiEnvelope<T>> {
    try {
      return await performRequest<T>(path, reqOptions)
    } catch (error) {
      if (error instanceof ApiClientError) options.onError?.(error)
      throw error
    }
  }

  async function performRequest<T>(
    path: string,
    reqOptions: ApiRequestOptions,
  ): Promise<ApiEnvelope<T>> {
    const method: HttpMethod = reqOptions.method ?? 'GET'
    const normalizedPath = normalizePath(path)
    const query = normalizeQuery(reqOptions.query)
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...reqOptions.headers,
    }

    if (reqOptions.body !== undefined && !('Content-Type' in headers)) {
      headers['Content-Type'] = 'application/json'
    }

    if (reqOptions.auth !== false) {
      const token = options.getAccessToken?.()
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
    }

    const resolved: ResolvedApiRequest = {
      method,
      path: normalizedPath,
      query,
      headers,
      body: reqOptions.body,
      signal: reqOptions.signal,
    }

    let status: number
    let payload: unknown
    let retryAfterSeconds: number | null = null

    if (mode === 'mock') {
      if (!options.mockTransport) {
        throw new ApiClientError({
          status: 503,
          opCode: 'SERVICE_UNAVAILABLE',
          message: 'Mock API transport is not configured.',
        })
      }
      const mockResponse = await options.mockTransport(resolved)
      status = mockResponse.status
      payload = mockResponse.body
      retryAfterSeconds = parseRetryAfterHeader(
        mockResponse.headers?.['Retry-After'] ?? mockResponse.headers?.['retry-after'],
      )
    } else {
      const url = buildUrl(baseUrl, normalizedPath, query)
      let response: Response
      try {
        response = await fetchImpl(url, {
          method,
          headers,
          body: reqOptions.body !== undefined ? JSON.stringify(reqOptions.body) : undefined,
          signal: reqOptions.signal,
        })
      } catch (error) {
        throw new ApiClientError({
          status: 0,
          opCode: 'NETWORK_ERROR',
          message: 'Unable to reach the BioMap Leyte API.',
          raw: error,
        })
      }

      status = response.status
      retryAfterSeconds = parseRetryAfterHeader(response.headers.get('Retry-After'))
      try {
        payload = await response.json()
      } catch (error) {
        if (!response.ok) {
          throw new ApiClientError({
            status,
            opCode: fallbackOpCodeForStatus(status),
            message: response.statusText || 'Request failed.',
            raw: error,
            retryAfterSeconds,
          })
        }
        throw new ApiClientError({
          status,
          opCode: 'INVALID_RESPONSE',
          message: 'Received a non-JSON response from the API.',
          raw: error,
        })
      }
    }

    if (!isApiEnvelope<T>(payload)) {
      throw new ApiClientError({
        status,
        opCode: status >= 400 ? fallbackOpCodeForStatus(status) : 'INVALID_RESPONSE',
        message: 'Unexpected response format from the BioMap Leyte API.',
        raw: payload,
        retryAfterSeconds,
      })
    }

    if (status < 200 || status >= 300) {
      throw new ApiClientError({
        status,
        opCode: payload.feedback.opCode,
        message: payload.feedback.message,
        raw: payload,
        retryAfterSeconds,
      })
    }

    return payload
  }

  return {
    mode,
    request,
    get: (path, opts) => request(path, { ...opts, method: 'GET' }),
    post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
    patch: (path, body, opts) => request(path, { ...opts, method: 'PATCH', body }),
    put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
    delete: (path, opts) => request(path, { ...opts, method: 'DELETE' }),
  }
}
