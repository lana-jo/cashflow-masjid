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

  // Header keamanan untuk semua halaman (SPEC §6.4). CSP longgar tapi
  // tanpa inline script eksternal: aplikasi tidak memuat skrip pihak
  // ketiga. 'unsafe-inline' untuk style karena Nuxt menyuntik style
  // critical inline saat SSR. Di dev, script-src ditambah 'unsafe-inline'
  // karena Nuxt menyuntik payload hidrasi sebagai script inline; tanpa
  // itu Vue gagal dihidrasi dan seluruh form tidak berfungsi (ditemukan
  // saat E2E: klik Masuk tidak memicu request apa pun).
  routeRules: {
    '/**': {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Content-Security-Policy': process.env.NODE_ENV === 'development'
          ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
          : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      }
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
