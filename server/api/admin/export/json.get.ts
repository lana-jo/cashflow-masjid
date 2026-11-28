import { defineEventHandler, setHeader, createError } from 'h3'
import { safeFileName } from '~~/shared/csv'

/**
 * Ekspor JSON penuh. Ini janji anti-lock-in (SPEC §8.2): kalau aplikasi
 * ini ditinggalkan, data tetap utuh dan terbaca tanpa perangkat lunak ini.
 *
 * Yang diekspor: semua tabel domain. Yang tidak: kunci enkripsi NIK, dan
 * kolom mustahik yang terenkripsi dikirim apa adanya dalam bentuk base64,
 * sehingga tanpa kunci tidak bisa dibaca. Itu disengaja.
 */
export default defineEventHandler(async (event) => {
  const admin = useAdminClient()

  const tables = [
    'funds',
    'categories',
    'transactions',
    'periods',
    'period_fund_snapshots',
    'attachments',
    'bank_accounts',
    'mosque_settings',
    'mustahik',
    'distributions',
    'import_batches',
    'profiles'
  ] as const

  const results = await Promise.all(
    tables.map(async (table) => {
      const { data, error } = await admin.from(table).select('*')
      return { table, data, error }
    })
  )

  const failed = results.filter((result) => result.error)
  if (failed.length > 0) {
    const names = failed.map((result) => `${result.table}: ${result.error?.message}`).join('; ')
    throw createError({
      statusCode: 500,
      statusMessage: `Ekspor dibatalkan, sebagian tabel gagal dibaca: ${names}`
    })
  }

  const payload: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    format_version: 1,
    note: 'Kolom nik_encrypted pada mustahik dikirim terenkripsi; tanpa kunci enkripsi isinya tidak terbaca. donor_name disertakan karena ini ekspor admin.',
    tables: Object.fromEntries(results.map((result) => [result.table, result.data ?? []]))
  }

  setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  setHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${safeFileName(['keuangan-masjid-lengkap'], 'json')}"`
  )

  return payload
})
