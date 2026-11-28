import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { createFundSchema } from '~~/shared/fund-schemas'

/** Menambah dana. Kategori "Saldo Awal" dibuat otomatis oleh trigger database. */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, createFundSchema.parse)
  const admin = useAdminClient()

  const { data, error } = await admin
    .from('funds')
    .insert({
      code: body.code,
      name: body.name,
      name_en: body.nameEn ?? null,
      kind: body.kind,
      description: body.description ?? null,
      sort_order: body.sortOrder
    })
    .select('id, code')
    .single()

  if (error) {
    // Kode dana duplikat adalah kesalahan paling mungkin di sini; pesannya
    // menyebut kode yang dipakai supaya bisa langsung diperbaiki.
    const duplicate = error.message.includes('funds_code_key')
    throw createError({
      statusCode: 422,
      statusMessage: duplicate
        ? `Kode "${body.code}" sudah dipakai dana lain`
        : `Dana ditolak database: ${error.message}`
    })
  }

  return { id: data?.id, code: data?.code }
})
