// Konfigurasi Nuxt. Preset nitro dibiarkan undefined di Vercel
// karena Vercel mendeteksi sendiri; Cloudflare hanya bila DEPLOY_TARGET=cloudflare.
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@nuxt/eslint'],
  css: ['~/assets/css/main.css'],
  devtools: { enabled: true },

  runtimeConfig: {
    supabaseServiceRoleKey: '',
    cronSecret: '',
    gsheetAllowedHost: 'docs.google.com',
    public: {
      supabaseUrl: '',
      supabaseAnonKey: '',
      siteUrl: 'http://localhost:3000'
    }
  },

  i18n: {
    defaultLocale: 'id',
    strategy: 'prefix_except_default',
    locales: [
      { code: 'id', language: 'id-ID', file: 'id.json', name: 'Indonesia' },
      { code: 'en', language: 'en-US', file: 'en.json', name: 'English' }
    ]
  },

  nitro: {
    preset: process.env.DEPLOY_TARGET === 'cloudflare' ? 'cloudflare_module' : undefined
  },

  typescript: {
    strict: true,
    typeCheck: false
  }
})
