import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { createDistributionSchema } from '~~/shared/zakat-schemas'
import { parseAmount } from '~~/shared/money'

/**
 * Mencatat penyaluran zakat. Trigger database membuat baris transaksi
 * expense di dana zakat dalam transaksi yang sama (satu penyaluran =
 * satu pengeluaran), jadi laporan penyaluran dan laporan kas tidak bisa
 * berbeda (SPEC §2.7).
 *
 * Periode tidak dikirim klien: diambil dari distributed_on oleh trigger
 * yang sama dengan transaksi biasa, jadi penyaluran ikut terkunci bila
 * bulan itu sudah ditutup.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, createDistributionSchema.parse)
  const adminUser = event.context.adminUser as { id: string }

  const amount = parseAmount(body.amount)
  if (amount === null || amount <= 0n) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Nominal tidak sah. Tulis angka rupiah, misalnya 500000 atau 500rb.'
    })
  }

  const admin = useAdminClient()

  // Mustahik harus ada dan aktif; asnaf distribusi diambil dari
  // mustahiknya, bukan dari klien, supaya tidak bisa dipilih berbeda.
  const { data: mustahik, error: mustahikError } = await admin
    .from('mustahik')
    .select('id, asnaf, is_active')
    .eq('id', body.mustahikId)
    .single()

  if (mustahikError || !mustahik) {
    throw createError({ statusCode: 404, statusMessage: 'Mustahik tidak ditemukan' })
  }
  if (!mustahik.is_active) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Mustahik ini nonaktif. Aktifkan lagi bila penyaluran tetap diberikan.'
    })
  }

  // Periode: cari atau buat untuk bulan distributed_on, sama seperti
  // resolve_period_and_lock pada transaksi. Dibuat dulu supaya
  // distributions.period_id (NOT NULL) bisa diisi.
  const periodDate = `${body.distributedOn.slice(0, 7)}-01`
  const { data: period, error: periodError } = await admin
    .from('periods')
    .select('id, status')
    .eq('year_month', periodDate)
    .maybeSingle()

  if (periodError) {
    throw createError({ statusCode: 500, statusMessage: `Gagal membaca periode: ${periodError.message}` })
  }

  let periodId = period?.id
  if (!periodId) {
    const { data: created, error: createError_ } = await admin
      .from('periods')
      .insert({ year_month: periodDate })
      .select('id')
      .single()
    if (createError_ || !created) {
      throw createError({
        statusCode: 422,
        statusMessage: `Periode tidak bisa dibuat: ${createError_?.message ?? 'tidak diketahui'}`
      })
    }
    periodId = created.id
  }
  else if (period && period.status !== 'open') {
    // `period` bisa null (sudah ditangani cabang if di atas), tapi
    // TypeScript tidak menyempitkan null di jalur else-if; cek eksplisit.
    throw createError({
      statusCode: 422,
      statusMessage: `Periode ${body.distributedOn.slice(0, 7)} sudah ${period.status}. Penyaluran tidak bisa dicatat di bulan terkunci.`
    })
  }

  const { data, error } = await admin
    .from('distributions')
    .insert({
      period_id: periodId,
      fund_id: body.fundId,
      mustahik_id: body.mustahikId,
      // Asnaf diambil dari mustahik, bukan dari input: trigger database
      // menolak distribusi yang asnafnya berbeda.
      asnaf: mustahik.asnaf,
      amount: amount.toString(),
      distributed_on: body.distributedOn,
      notes: body.notes ?? null,
      created_by: adminUser.id
    })
    .select('id')
    .single()

  if (error) {
    // Pesan Postgres memuat constraint yang bisa ditindaklanjuti:
    // dana bukan zakat, periode terkunci, jumlah melebihi saldo? (tidak
    // ada aturan saldo; zakat boleh menyalurkan sesuai hak).
    throw createError({
      statusCode: 422,
      statusMessage: `Penyaluran ditolak database: ${error.message}`
    })
  }

  return { id: data?.id }
})
