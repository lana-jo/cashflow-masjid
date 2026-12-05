import { z } from 'zod'
import { defineEventHandler, readValidatedBody } from 'h3'
import { authenticateAdmin } from '~~/server/utils/admin-auth'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, loginSchema.parse)
  await authenticateAdmin(event, body.email, body.password)
  return { ok: true }
})
