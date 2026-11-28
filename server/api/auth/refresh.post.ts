import { createError, defineEventHandler, getCookie, getRequestHeader } from 'h3'
import { setAdminSessionCookies, ADMIN_REFRESH_COOKIE, clearAdminSessionCookies } from '~~/server/utils/session'

/**
 * Perpanjang sesi admin dari refresh token di cookie. Access token
 * Supabase berlaku satu jam; tanpa endpoint ini sesi putus di tengah
 * penutupan buku meski refresh cookie masih berlaku tujuh hari.
 *
 * Cookie baru menimpa yang lama (rotasi): refresh token Supabase
 * berputar pada tiap pemakaian, jadi cookie lama tidak berfungsi lagi
 * setelah panggilan ini. Origin dicek manual karena route ini di luar
 * /api/admin/** yang dilindungi guard.
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const origin = getRequestHeader(event, 'origin')
  const siteUrl = config.public.siteUrl

  if (!siteUrl || !origin || origin !== siteUrl) {
    throw createError({ statusCode: 403, statusMessage: 'Origin tidak dikenal' })
  }

  const refreshToken = getCookie(event, ADMIN_REFRESH_COOKIE)

  if (!refreshToken) {
    throw createError({ statusCode: 401, statusMessage: 'Sesi habis, masuk kembali' })
  }

  const client = useSupabaseClient()
  const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken })

  if (error || !data.session) {
    // Refresh token kedaluwarsa atau dicabut: sesi benar-benar berakhir.
    clearAdminSessionCookies(event)
    throw createError({ statusCode: 401, statusMessage: 'Sesi habis, masuk kembali' })
  }

  setAdminSessionCookies(event, data.session.access_token, data.session.refresh_token)

  return { ok: true }
})
