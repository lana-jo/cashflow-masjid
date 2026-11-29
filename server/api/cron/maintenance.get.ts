import { defineEventHandler, createError, getHeader } from 'h3'
import { timingSafeEqual } from 'node:crypto'

/**
 * Bandingkan secret tanpa memberi tahu panjang: string biasa
 * (`a === b`) berhenti di byte pertama yang berbeda, dan waktu
 * respons membocorkan berapa byte awal yang benar.
 */
function secretMatches(provided: string, secret: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(secret)
  if (a.length !== b.length) {
    // Panjang berbeda tetap dibandingkan dengan buffer palsu supaya
    // waktu respons tidak membocorkan panjang secret.
    timingSafeEqual(b, b)
    return false
  }
  return timingSafeEqual(a, b)
}

/**
 * Cron harian: tugas ringan yang tidak boleh dilakukan pg_dump maupun
 * backup (IMPLEMENTATION §9). Dua hal:
 *   1. tandai lampiran 'pending' yang sudah lebih dari 7 hari menjadi
 *      'redacted'? Tidak: penandaan otomatis tidak boleh mengubah arti
 *      redaksi. Yang dilakukan adalah menghitungnya dan mengembalikan
 *      jumlahnya supaya laporan monitoring punya angka, bukan mendiamkan.
 *   2. cek integritas snapshot: setiap periode closed/published punya
 *      snapshot per dana aktif. Snapshot hilang berarti laporan bulan
 *      itu tidak bisa dipercaya dan harus diperbaiki sebelum dipakai.
 *
 * Dilindungi NUXT_CRON_SECRET lewat header Authorization: Bearer, karena
 * route ini bisa dipanggil siapa pun dari luar. Idempoten: dijalankan
 * kapan pun, hasilnya sama.
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const provided = getHeader(event, 'authorization')?.replace(/^Bearer\s+/i, '') ?? ''

  if (!config.cronSecret) {
    throw createError({
      statusCode: 503,
      statusMessage: 'NUXT_CRON_SECRET kosong: cron belum dikonfigurasi'
    })
  }
  if (!secretMatches(provided, config.cronSecret)) {
    throw createError({ statusCode: 401, statusMessage: 'Kron tidak sah' })
  }

  const admin = useAdminClient()

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const [pendingResult, snapshotResult] = await Promise.all([
    admin
      .from('attachments')
      .select('id, transaction_id, created_at', { count: 'exact' })
      .eq('redaction_status', 'pending')
      .lt('created_at', sevenDaysAgo)
      .order('created_at'),
    admin
      .from('periods')
      .select('id, year_month, status, period_fund_snapshots(id)')
      .in('status', ['closed', 'published'])
  ])

  if (pendingResult.error) {
    throw createError({ statusCode: 500, statusMessage: `Gagal membaca lampiran: ${pendingResult.error.message}` })
  }
  if (snapshotResult.error) {
    throw createError({ statusCode: 500, statusMessage: `Gagal membaca periode: ${snapshotResult.error.message}` })
  }

  const brokenSnapshots = (snapshotResult.data ?? [])
    .filter((period) => (period.period_fund_snapshots?.length ?? 0) === 0)
    .map((period) => period.year_month)

  return {
    checkedAt: new Date().toISOString(),
    pendingAttachmentsOlderThan7Days: {
      count: pendingResult.count ?? 0,
      items: (pendingResult.data ?? []).map((row) => ({
        id: row.id,
        transactionId: row.transaction_id,
        createdAt: row.created_at
      }))
    },
    periodsWithoutSnapshot: brokenSnapshots
  }
})
