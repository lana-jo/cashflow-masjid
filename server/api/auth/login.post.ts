import { z } from 'zod'
import { createError, defineEventHandler, readValidatedBody, getRequestIP } from 'h3'
import { setAdminSessionCookies } from '~~/server/utils/session'
import { isRateLimited, resetRateLimit } from '~~/server/utils/rate-limit'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  // Batasi tebakan sandi: 10 percobaan per 15 menit per IP. Supabase
  // punya rate limit sendiri, tapi verifikasi live menunjukkan 15
  // percobaan beruntun masih 400, jadi lapisan sendiri diperlukan.
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const rateKey = `login:${ip}`
  if (isRateLimited(rateKey)) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.'
    })
  }

  const body = await readValidatedBody(event, loginSchema.parse)

  const client = useSupabaseClient()
  const { data, error } = await client.auth.signInWithPassword({
    email: body.email,
    password: body.password
  })

  if (error || !data.session) {
    // Pesan sengaja tidak spesifik: memberi tahu "email salah" atau
    // "password salah" membantu siapa pun yang menebak.
    throw createError({ statusCode: 401, statusMessage: 'Email atau kata sandi salah' })
  }

  // Verifikasi profil admin sebelum sesi diberikan. Akun tanpa profil
  // admin aktif tidak boleh bisa masuk, walau kredensialnya benar.
  const admin = useAdminClient()
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .single()

  if (profileError || !profile || profile.role !== 'admin' || !profile.is_active) {
    // Respon sama persis dengan kredensial salah: membedakan "ada tapi
    // bukan admin" memberi tahu penyerang bahwa emailnya terdaftar.
    console.warn(`[auth/login] kredensial benar tapi bukan admin: ${data.user.id}`)
    throw createError({ statusCode: 401, statusMessage: 'Email atau kata sandi salah' })
  }

  // Login berhasil: percobaan ini bukan tebakan sandi, hapus catatan
  // supaya pengguna yang sering masuk-keluar tidak menghabiskan jatah.
  resetRateLimit(rateKey)

  setAdminSessionCookies(event, data.session.access_token, data.session.refresh_token)

  return { ok: true }
})
