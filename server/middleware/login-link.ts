import { z } from 'zod'
import { defineEventHandler, getRequestURL, sendRedirect, getQuery, getMethod, setResponseHeader } from 'h3'
import { authenticateAdmin } from '~~/server/utils/admin-auth'

const linkSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
})

/**
 * Link praktis dengan kredensial di query tidak boleh pernah sampai ke
 * renderer: Nuxt menyerialisasikan URL lengkap (termasuk query) ke
 * payload hidrasi di dalam HTML, jadi email dan password akan tercetak
 * di sumber halaman, terbaca lewat "view-source", dan tersimpan di log
 * akses server maupun proxy.
 *
 * Gerbang middleware ini sengaja lebar: begitu path menyerupai halaman
 * login (setelah prefix locale, trailing slash, dan huruf besar-kecil
 * dinormalisasi) dan salah satu parameter kredensial ada, request
 * dipotong di sini. Hanya request yang benar-benar lolos ke renderer
 * tanpa kredensial yang boleh dirender. Review keamanan 2026-12-05
 * menemukan enam varian (/en/admin/login, trailing slash, /Admin/Login,
 * email tidak valid, parameter duplikat, email kosong) yang lolos dan
 * mencetak kredensial di HTML; gerbang ini menutup semuanya.
 */
export default defineEventHandler(async (event) => {
  const url = getRequestURL(event)
  const normalized = url.pathname
    .replace(/^\/(en|id)(?=\/)/, '')
    .replace(/\/+$/, '')
    .toLowerCase()
  if (normalized !== '/admin/login') return

  // getQuery: satu kemunculan menjadi string, duplikat menjadi array,
  // bentuk bracket menjadi objek. Semua bentuk itu tetap berarti "ada
  // kredensial di URL" dan tidak boleh dirender. Nama parameter dicocokkan
  // tanpa memedulikan huruf besar-kecil: ?Email=&Password= sama-sama
  // kredensial di URL dan sama-sama akan tercetak di payload bila lolos.
  const query = getQuery(event)
  const hasCredentialParam = Object.keys(query).some((k) =>
    k.toLowerCase() === 'email' || k.toLowerCase() === 'password'
  )
  if (!hasCredentialParam) return

  // Respons 302 apa pun tidak boleh disimpan cache bersama: URL yang
  // memuat kredensial bisa ikut tersimpan di proxy.
  setResponseHeader(event, 'Cache-Control', 'no-store')

  // Selain GET/HEAD: jangan pernah mencoba login dari sini (login CSRF),
  // tapi juga jangan biarkan renderer mencetak kredensial. Alihkan ke
  // form bersih dengan GET biasa.
  const method = getMethod(event)
  if (method !== 'GET' && method !== 'HEAD') {
    return sendRedirect(event, '/admin/login', 303)
  }

  const email = query.email ?? query.Email ?? query.EMAIL
  const password = query.password ?? query.Password ?? query.PASSWORD
  const parsed = typeof email === 'string' && typeof password === 'string'
    ? linkSchema.safeParse({ email, password })
    : { success: false as const }

  if (!parsed.success) {
    // Bentuk apa pun yang tidak bisa dipakai login tetap dialihkan ke
    // form bersih. URL yang memuat kredensial tidak pernah dirender.
    return sendRedirect(event, '/admin/login', 302)
  }

  try {
    await authenticateAdmin(event, parsed.data.email, parsed.data.password)
  } catch (error) {
    // 401 sengaja tidak dibedakan (anti-enumeration). Status lain
    // dicatat supaya gangguan konfigurasi tidak hilang tanpa jejak.
    const status = (error as { statusCode?: number }).statusCode
    if (status !== undefined && status !== 401) {
      console.warn(`[login-link] login gagal non-401: ${status}`)
    }
    return sendRedirect(event, '/admin/login', 302)
  }
  return sendRedirect(event, '/admin', 302)
})
