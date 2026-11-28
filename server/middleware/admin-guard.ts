import { defineEventHandler, getRequestHeader, getRequestURL, createError } from 'h3'

/**
 * Guard admin. Berlaku untuk setiap request ke /api/admin/**.
 *
 * Urutan yang ditegakkan:
 *   1. Origin diperiksa untuk method yang mengubah data (CSRF).
 *   2. Access token dibaca dari cookie dan diverifikasi ke Supabase.
 *   3. Profil harus admin aktif.
 *
 * Guard mengembalikan 401 sebelum menyentuh klien service role, jadi
 * klien itu tidak pernah dibuat untuk pemanggil yang belum terverifikasi.
 * Yang bukan admin juga tidak diberi tahu apa pun tentang akunnya.
 */
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  if (!url.pathname.startsWith('/api/admin/')) {
    return
  }

  const method = event.method
  if (method !== 'GET' && method !== 'HEAD') {
    const config = useRuntimeConfig(event)
    const origin = getRequestHeader(event, 'origin')

    // Tidak ada fallback ke Host: header itu dikirim pemanggil, jadi
    // memakainya sebagai pembanding sama dengan mematikan origin check
    // diam-diam. Gagal keras lebih baik daripada guard bohong.
    const siteUrl = config.public.siteUrl
    if (!siteUrl) {
      throw createError({ statusCode: 503, statusMessage: 'NUXT_PUBLIC_SITE_URL belum diisi' })
    }

    if (!origin) {
      throw createError({ statusCode: 403, statusMessage: 'Origin tidak ada' })
    }

    if (origin !== siteUrl) {
      throw createError({ statusCode: 403, statusMessage: 'Origin tidak dikenal' })
    }
  }

  const accessToken = getCookie(event, ADMIN_SESSION_COOKIE)
  if (!accessToken) {
    throw createError({ statusCode: 401, statusMessage: 'Belum masuk' })
  }

  const client = useSupabaseClient()
  const { data, error } = await client.auth.getUser(accessToken)

  if (error || !data.user) {
    clearAdminSessionCookies(event)
    throw createError({ statusCode: 401, statusMessage: 'Sesi tidak sah' })
  }

  const admin = useAdminClient()
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .single()

  if (profileError || !profile || profile.role !== 'admin' || !profile.is_active) {
    clearAdminSessionCookies(event)
    throw createError({ statusCode: 403, statusMessage: 'Bukan admin' })
  }

  // Identitas tersimpan di event supaya route admin tidak perlu verifikasi
  // ulang, dan audit log bisa mencatat pelakunya.
  event.context.adminUser = { id: data.user.id, email: data.user.email ?? '' }
})
