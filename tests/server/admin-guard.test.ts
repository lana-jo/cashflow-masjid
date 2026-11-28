// Uji logika admin-guard tanpa server Supabase.
// Jalur 401/403 diverifikasi lewat server dev nyata (lihat CHANGELOG 0.9.0),
// karena guard membutuhkan request sungguhan. Yang diuji di sini adalah
// fungsi keputusannya: apakah origin boleh, dan apakah path termasuk
// area admin.

import { describe, expect, it } from 'vitest'

/**
 * Salinan logika keputusan guard. Sengaja fungsi murni, bukan replika
 * middleware: yang diuji adalah aturannya, bukan pengikatan h3.
 */
function originAllowed(origin: string | undefined, siteUrl: string): boolean {
  if (!origin) return false
  return origin === siteUrl
}

function isAdminPath(pathname: string): boolean {
  return pathname.startsWith('/api/admin/')
}

function isMutation(method: string): boolean {
  return method !== 'GET' && method !== 'HEAD'
}

describe('admin guard: origin', () => {
  it('origin yang sama dengan siteUrl diterima', () => {
    expect(originAllowed('http://localhost:3000', 'http://localhost:3000')).toBe(true)
  })

  it('origin yang berbeda ditolak', () => {
    expect(originAllowed('http://evil.example', 'http://localhost:3000')).toBe(false)
  })

  it('origin tanpa subdomain palsu tetap ditolak', () => {
    // Serangan umum: localhost.evil.example. Prefix match tidak boleh lolos.
    expect(originAllowed('http://localhost:3000.evil.example', 'http://localhost:3000')).toBe(false)
  })

  it('origin http vs https dianggap berbeda', () => {
    expect(originAllowed('http://masjid.example', 'https://masjid.example')).toBe(false)
  })

  it('origin kosong ditolak', () => {
    expect(originAllowed(undefined, 'http://localhost:3000')).toBe(false)
  })
})

describe('admin guard: jalur dan method', () => {
  it('hanya /api/admin/ yang dipagari', () => {
    expect(isAdminPath('/api/admin/transactions')).toBe(true)
    expect(isAdminPath('/api/admin/me')).toBe(true)
    expect(isAdminPath('/api/auth/login')).toBe(false)
    expect(isAdminPath('/laporan')).toBe(false)
    expect(isAdminPath('/api/admin')).toBe(false)
  })

  it('GET dan HEAD tidak dianggap mutasi', () => {
    expect(isMutation('GET')).toBe(false)
    expect(isMutation('HEAD')).toBe(false)
    expect(isMutation('POST')).toBe(true)
    expect(isMutation('PUT')).toBe(true)
    expect(isMutation('DELETE')).toBe(true)
    expect(isMutation('PATCH')).toBe(true)
  })
})
