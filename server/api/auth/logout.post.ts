import { defineEventHandler } from 'h3'
import { clearAdminSessionCookies } from '~~/server/utils/session'

export default defineEventHandler((event) => {
  clearAdminSessionCookies(event)
  return { ok: true }
})
