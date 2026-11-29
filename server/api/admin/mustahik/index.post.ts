import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { createMustahikSchema } from '~~/shared/zakat-schemas'

/**
 * Menambah mustahik. NIK (bila diisi) dienkripsi oleh private.encrypt_nik
 * DI DATABASE, bukan di aplikasi: kunci tidak pernah meninggalkan
 * database, dan tidak ada jalur aplikasi yang bisa menyimpan NIK sebagai
 * teks. RPC insert_mustahik_secure() melakukan itu; tabel tidak menerima
 * insert langsung dengan nik_encrypted dari klien.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, createMustahikSchema.parse)
  const admin = useAdminClient()

  const { data, error } = await admin.rpc('insert_mustahik_secure', {
    p_name: body.name,
    p_asnaf: body.asnaf,
    p_nik: body.nik ?? null,
    p_address: body.address ?? null,
    p_phone: body.phone ?? null,
    p_notes: body.notes ?? null
  })

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Mustahik ditolak database: ${error.message}`
    })
  }

  return { id: data as string }
})
