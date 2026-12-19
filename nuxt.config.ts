export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  css: [
    '@fontsource/newsreader/400.css',
    '@fontsource/newsreader/400-italic.css',
    '@fontsource/newsreader/500.css',
    '@fontsource/newsreader/600.css',
    '@fontsource/finger-paint/400.css',
    '~/assets/css/tokens.css',
    '~/assets/css/main.css',
  ],

  runtimeConfig: {
    public: {
      appName: 'BioMap Leyte',
      operatorName: 'Makersphere',
      appUrl: 'https://sentinel-web-ten-psi.vercel.app',
      contactEmail: 'privacy@makersphere.ph',
      policyVersion: '1.1',
      policyEffectiveDate: 'December 17, 2026',
      apiBaseUrl: '',
      apiMode: 'live',
      appEnv: 'production',
      enableTestPasswordAuth: false,
      supabaseUrl: '',
      supabaseAnonKey: '',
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
