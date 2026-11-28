import { defineEventHandler, createError } from 'h3'

/**
 * Ringkasan sesi admin untuk shell admin. Hanya sampai sini kalau
 * admin-guard lolos, jadi profil dijamin ada dan aktif.
 */
export default defineEventHandler((event) => {
  const adminUser = event.context.adminUser as { id: string, email: string } | undefined

  if (!adminUser) {
    throw createError({ statusCode: 401, statusMessage: 'Belum masuk' })
  }

  return { id: adminUser.id, email: adminUser.email }
})
