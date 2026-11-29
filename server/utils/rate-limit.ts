/**
 * Rate limit sederhana in-memory untuk endpoint sensitif (login).
 * Cukup untuk satu deployment satu masjid: penyerang tidak bisa
 * menebak sandi tanpa batas, dan tidak ada dependensi baru (R45:
 * Redis/upstash berlebihan untuk skala ini).
 *
 * Map tumbuh hanya bila ada banyak IP berbeda; entri dibersihkan saat
 * jendela berakhir. Batas jumlah entri dijaga dengan pembersihan
 * periodik sederhana.
 */
const attempts = new Map<string, number[]>()
const WINDOW_MS = 15 * 60 * 1000 // 15 menit
const MAX_ATTEMPTS = 10

export function isRateLimited(key: string): boolean {
  const now = Date.now()
  const recent = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS)

  if (recent.length >= MAX_ATTEMPTS) {
    attempts.set(key, recent)
    return true
  }

  recent.push(now)
  attempts.set(key, recent)

  // Pembersihan entri kadaluarsa agar map tidak tumbuh tanpa batas.
  if (attempts.size > 1000) {
    for (const [k, times] of attempts) {
      if (times.every((t) => now - t >= WINDOW_MS)) attempts.delete(k)
    }
  }

  return false
}

/**
 * Menghapus catatan percobaan untuk satu kunci. Dipanggil setelah login
 * berhasil: percobaan yang berhasil bukan tebakan, dan tanpa reset ini
 * pengguna yang sering masuk-keluar (atau pengujian) menghabiskan jatah
 * 10 percobaan dalam 15 menit meski tidak pernah salah sandi.
 */
export function resetRateLimit(key: string): void {
  attempts.delete(key)
}
