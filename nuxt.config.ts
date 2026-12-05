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
  // critical inline saat SSR. script-src tetap memuat 'unsafe-inline' di
  // produksi: payload hidrasi Nuxt juga dikirim sebagai script inline,
  // dan tanpa itu Vue gagal dihidrasi, tombol Masuk tidak memicu request
  // apa pun (ditemukan 2026-12-05: login produksi mati total, dev normal
  // karena cabang dev sudah memakai 'unsafe-inline').
  routeRules: {
    '/**': {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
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
