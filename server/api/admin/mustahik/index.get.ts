import { defineEventHandler, createError } from 'h3'

/**
 * Daftar mustahik untuk halaman admin. NIK tidak ikut dikirim: kolom
 * itu hanya dibaca lewat endpoint terpisah per baris, supaya daftar
 * tidak menjadi salinan data pribadi di memori browser.
 */
export default defineEventHandler(async () => {
  const admin = useAdminClient()

  const { data, error } = await admin
    .from('mustahik')
    .select('id, name, asnaf, address, phone, notes, is_active, created_at, nik_encrypted')
    .order('is_active', { ascending: false })
    .order('name')

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca mustahik: ${error.message}`
    })
  }

  // Statistik penyaluran per mustahik: total dan jumlah, untuk kolom
  // ringkas. Satu query agregat, bukan N+1.
  const { data: totals, error: totalsError } = await admin
    .from('distributions')
    .select('mustahik_id, amount')

  if (totalsError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca penyaluran: ${totalsError.message}`
    })
  }

  const summary = new Map<string, { total: bigint, count: number }>()
  for (const row of totals ?? []) {
    const current = summary.get(row.mustahik_id) ?? { total: 0n, count: 0 }
    current.total += BigInt(row.amount)
    current.count += 1
    summary.set(row.mustahik_id, current)
  }

  return {
    mustahik: (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      asnaf: row.asnaf,
      address: row.address,
      phone: row.phone,
      notes: row.notes,
      is_active: row.is_active,
      created_at: row.created_at,
      totalDistributed: (summary.get(row.id)?.total ?? 0n).toString(),
      distributionCount: summary.get(row.id)?.count ?? 0,
      // Bentuk ada/tidaknya NIK dikirim, isinya tidak. Enkripsi tetap
      // di database; yang dikirim hanya penanda untuk tombol "Lihat NIK".
      hasNik: row.nik_encrypted !== null
    }))
  }
})
