import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { updateSettingsSchema } from '~~/shared/fund-schemas'

/** Mengubah identitas masjid. Semua field adalah data, bukan konstanta kode (D9). */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, updateSettingsSchema.parse)
  const admin = useAdminClient()

  const patch: Record<string, unknown> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.nameEn !== undefined) patch.name_en = body.nameEn
  if (body.address !== undefined) patch.address = body.address
  if (body.contactPhone !== undefined) patch.contact_phone = body.contactPhone
  if (body.contactEmail !== undefined) patch.contact_email = body.contactEmail
  if (body.dkmChairName !== undefined) patch.dkm_chair_name = body.dkmChairName
  if (body.localeDefault !== undefined) patch.locale_default = body.localeDefault
  if (body.signatureEnabled !== undefined) patch.signature_enabled = body.signatureEnabled
  if (body.ledgerStartOn !== undefined) patch.ledger_start_on = body.ledgerStartOn

  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'Tidak ada kolom yang diubah' })
  }

  const { error } = await admin
    .from('mosque_settings')
    .update(patch)
    .eq('id', true)

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Pengaturan ditolak database: ${error.message}`
    })
  }

  return { ok: true }
})
