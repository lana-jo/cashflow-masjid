// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  // Kunci service role hanya boleh hidup di server/. Impor dari app/ adalah
  // kebocoran kunci, jadi dilarang di level lint, bukan hanya konvensi.
  // `files` membatasi aturan ke app/ saja; file di server/ memang boleh
  // memakai modul server, dan tanpa batasan ini aturan menembak dirinya
  // sendiri di server/api/auth/*.
  files: ['app/**/*.{vue,ts}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/supabase-admin*', '~~/server/**', '##/server/**', '#supabase-admin'],
            message:
              'Modul server (service role) tidak boleh diimpor dari app/. Panggil lewat /api route.'
          }
        ]
      }
    ]
  }
})
