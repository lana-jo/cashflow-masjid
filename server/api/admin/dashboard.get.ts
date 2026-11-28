import { defineEventHandler, createError } from 'h3'

/**
 * Ringkasan dasbor admin: saldo per dana, jumlah transaksi draft,
 * periode yang belum ditutup, dan lampiran yang belum diblur.
 */
export default defineEventHandler(async () => {
  const admin = useAdminClient()

  const [balancesResult, draftResult, openPeriodsResult, pendingAttachmentsResult] = await Promise.all([
    admin
      .from('v_public_balances')
      .select('code, name, kind, balance')
      .order('code'),
    admin
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'draft')
      .is('deleted_at', null),
    admin
      .from('periods')
      .select('year_month, status', { count: 'exact' })
      .eq('status', 'open')
      .order('year_month', { ascending: false }),
    admin
      .from('attachments')
      .select('id', { count: 'exact', head: true })
      .eq('redaction_status', 'pending')
  ])

  for (const [label, result] of [
    ['saldo', balancesResult],
    ['transaksi draft', draftResult],
    ['periode', openPeriodsResult],
    ['lampiran', pendingAttachmentsResult]
  ] as const) {
    if (result.error) {
      throw createError({
        statusCode: 500,
        statusMessage: `Gagal membaca ${label}: ${result.error.message}`
      })
    }
  }

  return {
    balances: balancesResult.data ?? [],
    draftCount: draftResult.count ?? 0,
    openPeriods: openPeriodsResult.data ?? [],
    pendingAttachments: pendingAttachmentsResult.count ?? 0
  }
})
