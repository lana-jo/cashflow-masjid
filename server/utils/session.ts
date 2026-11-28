import type { H3Event } from 'h3'

/**
 * Nama cookie sesi admin. Cookie httpOnly berisi access token Supabase;
 * refresh token disimpan juga supaya sesi bisa diperpanjang tanpa login
 * ulang di tengah penutupan buku.
 */
export const ADMIN_SESSION_COOKIE = 'admin_session'
export const ADMIN_REFRESH_COOKIE = 'admin_refresh'

const SESSION_MAX_AGE = 60 * 60 // satu jam, sama dengan masa berlaku JWT Supabase
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7 // satu minggu

export function setAdminSessionCookies(event: H3Event, accessToken: string, refreshToken: string): void {
  setCookie(event, ADMIN_SESSION_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE
  })
  setCookie(event, ADMIN_REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: REFRESH_MAX_AGE
  })
}

export function clearAdminSessionCookies(event: H3Event): void {
  deleteCookie(event, ADMIN_SESSION_COOKIE, { path: '/' })
  deleteCookie(event, ADMIN_REFRESH_COOKIE, { path: '/' })
}
