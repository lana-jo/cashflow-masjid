import { createClient } from '@supabase/supabase-js'
import { createError } from 'h3'

/**
 * Klien publik: memakai anon key, tunduk pada RLS. Dipakai server route
 * yang membaca data terbit untuk halaman publik.
 */
export function useSupabaseClient() {
  const config = useRuntimeConfig()

  if (!config.public.supabaseUrl || !config.public.supabaseAnonKey) {
    // 503, bukan 500: ini kondisi penyiapan, bukan kerusakan. Pesan menyebut
    // variabelnya supaya yang memasang tahu apa yang kurang.
    throw createError({
      statusCode: 503,
      statusMessage: 'Supabase belum dikonfigurasi: NUXT_PUBLIC_SUPABASE_URL dan NUXT_PUBLIC_SUPABASE_ANON_KEY kosong'
    })
  }

  return createClient(config.public.supabaseUrl, config.public.supabaseAnonKey, {
    auth: { persistSession: false }
  })
}

/**
 * Klien admin: service role, melewati RLS. HANYA boleh dipanggil dari
 * route server setelah admin-guard lolos. Impor dari app/ diblokir oleh
 * aturan `no-restricted-imports` di eslint.config.mjs.
 */
export function useAdminClient() {
  const config = useRuntimeConfig()

  if (!config.public.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Supabase belum dikonfigurasi: NUXT_SUPABASE_SERVICE_ROLE_KEY kosong'
    })
  }

  return createClient(config.public.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false }
  })
}
