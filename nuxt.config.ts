export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  css: [
    '@fontsource/newsreader/400.css',
    '@fontsource/newsreader/400-italic.css',
    '@fontsource/newsreader/500.css',
    '@fontsource/newsreader/600.css',
    '~/assets/css/tokens.css',
    '~/assets/css/main.css',
  ],

  runtimeConfig: {
    codeNameApiBase: process.env.CODE_NAME_API_BASE || '',
    codeNameWebProxyKey: process.env.CODE_NAME_WEB_PROXY_KEY || '',
    codeNameApiProxyKey: process.env.CODE_NAME_API_PROXY_KEY || '',
    public: {
      appName: 'BioMap Leyte',
      operatorName: 'Makersphere',
      appUrl: 'https://biomap-leyte.vercel.app',
      contactEmail: 'privacy@makersphere.ph',
      policyVersion: '1.0',
      policyEffectiveDate: 'November 1, 2026',
    },
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'en',
      },
      title: 'BioMap Leyte',
      titleTemplate: '%s — BioMap Leyte',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content:
            'BioMap Leyte is a privacy-first wildlife observation platform for Leyte operated by Makersphere.',
        },
      ],
    },
  },

  routeRules: {
    '/': { prerender: true },
    '/privacy': { prerender: true },
    '/terms': { prerender: true },
    '/cookies': { prerender: true },
    '/data-deletion': { prerender: true },
    '/api/health': {
      headers: {
        'cache-control': 'no-store',
      },
    },
  },

  nitro: {
    prerender: {
      routes: ['/', '/privacy', '/terms', '/cookies', '/data-deletion'],
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },
})
