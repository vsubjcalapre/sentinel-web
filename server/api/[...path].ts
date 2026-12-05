import {
  defineEventHandler,
  getRequestHeaders,
  getRequestIP,
  getRequestURL,
  readRawBody,
  sendRedirect,
  setResponseStatus,
} from 'h3'
import { proxyApiRequest } from '../utils/apiProxy'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const url = getRequestURL(event)
  const result = await proxyApiRequest({
    apiBase: config.codeNameApiBase,
    apiProxyKey: config.codeNameApiProxyKey,
    webProxyKey: config.codeNameWebProxyKey,
    method: event.method,
    path: url.pathname,
    query: url.search,
    body:
      event.method === 'GET' || event.method === 'HEAD'
        ? undefined
        : await readRawBody(event),
    headers: getRequestHeaders(event),
    clientIp: getRequestIP(event, { xForwardedFor: false }) || 'unknown',
  })

  if (result.kind === 'redirect') {
    return sendRedirect(event, '/', 302)
  }

  setResponseStatus(event, result.status)
  return result.data
})
