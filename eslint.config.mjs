// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    // Kunci service role hanya boleh hidup di server/. Impor dari app/ adalah
    // kebocoran kunci, jadi dilarang di level lint, bukan hanya konvensi.
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/supabase-admin*', '~~/server/**', '#supabase-admin'],
            message:
              'Modul server (service role) tidak boleh diimpor dari app/. Panggil lewat /api route.'
          }
        ]
      }
    ]
  }
})
