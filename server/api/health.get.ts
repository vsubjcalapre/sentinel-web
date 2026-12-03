export default defineEventHandler(() => {
  return {
    status: 'ok',
    service: 'sentinel-web',
    timestamp: new Date().toISOString(),
  }
})
