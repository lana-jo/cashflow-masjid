import { z } from 'zod'
import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { parseCsv, rowsToObjects, detectDelimiter } from '~~/shared/csv-parse'
import { suggestMapping, validateRow, dedupKey, COLUMN_ROLES, type ImportContext } from '~~/shared/import-mapping'
import { normalizeGsheetUrl, GsheetUrlError } from '~~/shared/gsheet-url'

const MAX_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 5000
const FETCH_TIMEOUT_MS = 10_000

const bodySchema = z.object({
  source: z.enum(['csv', 'gsheet']),
  /**
   * csv   : isi berkas sebagai teks (diunggah klien).
   * gsheet: URL Google Sheets.
   */
  content: z.string().optional(),
  url: z.string().url().optional(),
  fileName: z.string().max(200).optional(),
  /** Pemetaan kolom dari pratinjau; bila kosong, ditebak dari header. */
  mapping: z.array(z.enum(COLUMN_ROLES).nullable()).optional(),
  /** true = benar-benar menyimpan; false = hanya pratinjau. */
  commit: z.boolean().default(false)
})

/** Mengambil CSV dari Google Sheets dengan timeout dan batas ukuran. */
async function fetchGsheet(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'keuangan-masjid-import/1.0' }
    })

    // Redirect tidak diikuti: 3xx hampir pasti percobaan mengalihkan ke
    // host lain, dan membiarkannya berarti allowlist tidak berarti apa-apa.
    if (response.status >= 300 && response.status < 400) {
      throw createError({
        statusCode: 422,
        statusMessage: 'Google Sheets mengalihkan ke alamat lain. Pastikan spreadsheet dibagikan "siapa pun dengan tautan".'
      })
    }
    if (!response.ok) {
      throw createError({
        statusCode: response.status === 404 ? 404 : 422,
        statusMessage: `Google Sheets menolak (status ${response.status}). Periksa izin berbagi spreadsheet.`
      })
    }

    const length = Number(response.headers.get('content-length') ?? 0)
    if (length > MAX_BYTES) {
      throw createError({ statusCode: 413, statusMessage: 'Berkas lebih dari 5 MB' })
    }

    const text = await response.text()
    // Batas byte juga diperiksa setelah dibaca, karena content-length
    // bisa tidak ada (chunked).
    if (new TextEncoder().encode(text).length > MAX_BYTES) {
      throw createError({ statusCode: 413, statusMessage: 'Berkas lebih dari 5 MB' })
    }
    return text
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw createError({ statusCode: 504, statusMessage: 'Google Sheets tidak merespons dalam 10 detik' })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Impor transaksi dari CSV atau Google Sheets. Kontrak dua langkah:
 * commit=false mengembalikan pemetaan, ringkasan, dan galat per baris;
 * commit=true menyimpan baris valid.
 *
 * Yang TIDAK dilakukan: membuat dana/kategori yang tidak dikenal.
 * Impor diam-diam yang membuat kategori baru adalah cara tercepat
 * mengacaukan laporan (SPEC §8.1).
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse)
  const adminUser = event.context.adminUser as { id: string }

  const admin = useAdminClient()

  // Isi CSV: dari unggahan atau dari Google Sheets.
  let text: string
  let fileName: string
  if (body.source === 'gsheet') {
    if (!body.url) {
      throw createError({ statusCode: 422, statusMessage: 'URL Google Sheets kosong' })
    }
    const config = useRuntimeConfig(event)
    let normalized: string
    try {
      normalized = normalizeGsheetUrl(body.url, config.gsheetAllowedHost)
    } catch (error) {
      if (error instanceof GsheetUrlError) {
        throw createError({ statusCode: 422, statusMessage: error.message })
      }
      throw error
    }
    text = await fetchGsheet(normalized)
    fileName = 'Google Sheets'
  } else {
    if (!body.content) {
      throw createError({ statusCode: 422, statusMessage: 'Isi CSV kosong' })
    }
    if (new TextEncoder().encode(body.content).length > MAX_BYTES) {
      throw createError({ statusCode: 413, statusMessage: 'Berkas lebih dari 5 MB' })
    }
    text = body.content
    fileName = body.fileName ?? 'unggahan.csv'
  }

  const parsed = parseCsv(text, body.source === 'gsheet' ? detectDelimiter(text) : undefined)

  if (parsed.header.length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'Berkas tidak punya header' })
  }
  if (parsed.rows.length > MAX_ROWS) {
    throw createError({ statusCode: 413, statusMessage: `Maksimum ${MAX_ROWS} baris per impor` })
  }

  const mapping = body.mapping ?? suggestMapping(parsed.header)
  if (mapping.length !== parsed.header.length) {
    throw createError({ statusCode: 422, statusMessage: 'Pemetaan kolom tidak cocok dengan header' })
  }

  // Konteks dana dan kategori.
  const [fundsResult, categoriesResult] = await Promise.all([
    admin.from('funds').select('id, code, name').eq('is_active', true),
    admin.from('categories').select('id, fund_id, name, direction').eq('is_active', true)
  ])
  if (fundsResult.error || categoriesResult.error) {
    throw createError({ statusCode: 500, statusMessage: 'Gagal membaca dana dan kategori' })
  }

  const context: ImportContext = {
    funds: fundsResult.data ?? [],
    categories: (categoriesResult.data ?? []) as ImportContext['categories']
  }

  const objects = rowsToObjects(parsed)
  const validated = objects.map((row, index) => validateRow(row, mapping, context, index + 2))

  // Dedup terhadap database dan di dalam batch itu sendiri.
  const seen = new Set<string>()
  const { data: existing } = await admin
    .from('transactions')
    .select('occurred_on, amount, fund_id, description')
    .is('deleted_at', null)
  for (const row of existing ?? []) {
    seen.add(dedupKey({
      occurredOn: row.occurred_on,
      amount: row.amount,
      fundId: row.fund_id,
      description: row.description ?? ''
    }))
  }

  const duplicates: number[] = []
  for (const row of validated) {
    if (!row.data) continue
    const key = dedupKey(row.data)
    if (seen.has(key)) {
      duplicates.push(row.rowNumber)
      row.data = undefined
      row.errors.push('duplikat: baris dengan tanggal, nominal, dana, dan keterangan sama sudah ada')
    } else {
      seen.add(key)
    }
  }

  const invalid = validated.filter((row) => row.errors.length > 0)
  const valid = validated.filter((row) => row.data !== undefined)

  const summary = {
    rowCount: validated.length,
    validCount: valid.length,
    invalidCount: invalid.length,
    duplicateCount: duplicates.length,
    invalid: invalid.slice(0, 50),
    header: parsed.header,
    mapping
  }

  if (!body.commit) {
    return { ...summary, committed: false }
  }

  if (valid.length === 0) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Tidak ada baris yang bisa disimpan. Perbaiki galat di pratinjau lebih dulu.'
    })
  }

  // Batch dicatat dulu; baris transaksi menunjuk ke batch agar impor
  // bisa dibatalkan utuh selama periodenya belum ditutup.
  const { data: batch, error: batchError } = await admin
    .from('import_batches')
    .insert({
      file_name: fileName,
      source: body.source === 'gsheet' ? 'gsheet' : 'csv',
      row_count: validated.length,
      inserted: 0,
      skipped: invalid.length,
      failed: 0,
      mapping: Object.fromEntries(parsed.header.map((name, index) => [name, mapping[index] ?? null])),
      error_log: invalid.map((row) => ({ row: row.rowNumber, errors: row.errors })),
      created_by: adminUser.id
    })
    .select('id')
    .single()

  if (batchError || !batch) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal mencatat batch impor: ${batchError?.message ?? 'tidak diketahui'}`
    })
  }

  const inserts = valid.map((row) => ({
    fund_id: row.data!.fundId,
    category_id: row.data!.categoryId,
    type: row.data!.type,
    amount: row.data!.amount,
    occurred_on: row.data!.occurredOn,
    description: row.data!.description,
    donor_name: row.data!.donorName,
    method: row.data!.method,
    reference_no: row.data!.referenceNo,
    status: 'draft',
    import_batch_id: batch.id,
    created_by: adminUser.id
  }))

  const { error: insertError, count: insertedCount } = await admin
    .from('transactions')
    .insert(inserts, { count: 'exact' })

  if (insertError) {
    // Baris gagal disimpan: batch ditandai gagal dan tidak ada transaksi
    // yang tersimpan (insert Supabase atomik per pernyataan). Pesan
    // database memuat constraint yang bisa ditindaklanjuti.
    await admin.from('import_batches').update({ failed: inserts.length }).eq('id', batch.id)
    throw createError({
      statusCode: 422,
      statusMessage: `Impor ditolak database: ${insertError.message}`
    })
  }

  await admin
    .from('import_batches')
    .update({ inserted: insertedCount ?? inserts.length })
    .eq('id', batch.id)

  return {
    ...summary,
    committed: true,
    imported: insertedCount ?? inserts.length,
    batchId: batch.id,
    hint: 'Baris masuk sebagai draft. Periksa, lalu terbitkan lewat halaman Transaksi.'
  }
})
