import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError } from 'h3'

const idParams = z.object({ id: z.string().uuid() })

/**
 * Membaca NIK satu mustahik dalam bentuk asli, hanya untuk admin yang
 * sudah lolos guard. Dipanggil tombol "Lihat NIK" dan tidak pernah
 * disertakan di daftar.
 *
 * Dekripsi terjadi di database (RPC security definer); kunci tidak
 * pernah dikirim ke aplikasi. Respons tidak di-cache dan ditandai
 * supaya tidak tersimpan di cache bersama.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  setHeaders(event, { 'Cache-Control': 'no-store' })

  const admin = useAdminClient()

  const { data, error } = await admin.rpc('read_mustahik_nik', { p_id: id })

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `NIK tidak bisa dibaca: ${error.message}`
    })
  }

  return { nik: (data as string | null) ?? null }
})
