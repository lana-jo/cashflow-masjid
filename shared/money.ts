// Kontrak uang: satu-satunya tempat parse dan format nominal.
// Rupiah disimpan sebagai bigint tanpa desimal (keputusan D10).
// Tidak ada aritmetika uang di komponen.

const SUFFIXES: Record<string, bigint> = {
  rb: 1_000n,
  ribu: 1_000n,
  k: 1_000n,
  jt: 1_000_000n,
  juta: 1_000_000n
}

// Batas atas dipilih agar nilai selalu aman dikonversi ke Number untuk tampilan.
const MAX_AMOUNT = 1_000_000_000_000n

/**
 * Membuang pemisah ribuan, atau menolak bila polanya ambigu.
 * Pemisah hanya sah sebagai pemisah ribuan: grup pertama 1 sampai 3 digit,
 * sisanya tepat 3 digit. Karena itu "1,5jt" ditolak, bukan dibaca sebagai 15jt.
 */
function stripThousandSeparators(raw: string): string | null {
  if (!/[.,]/.test(raw)) return /^\d+$/.test(raw) ? raw : null

  const groups = raw.split(/[.,]/)
  const head = groups[0]
  if (head === undefined) return null
  if (groups.some((group) => !/^\d+$/.test(group))) return null
  if (head.length < 1 || head.length > 3) return null
  if (groups.slice(1).some((group) => group.length !== 3)) return null

  return groups.join('')
}

/**
 * Mengubah input pengguna menjadi nominal rupiah.
 * Menerima "50000", "50.000", "50,000", "50rb", "50k", "1,5jt" ditolak.
 * Mengembalikan null bila input tidak sah, bukan menebak.
 */
export function parseAmount(input: string): bigint | null {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, '')
  if (!normalized) return null

  const match = normalized.match(/^([\d.,]+)(rb|ribu|k|jt|juta)?$/)
  if (!match) return null

  const digits = stripThousandSeparators(match[1] ?? '')
  if (digits === null) return null

  const suffix = match[2]
  const multiplier = suffix === undefined ? 1n : SUFFIXES[suffix]
  if (multiplier === undefined) return null

  const amount = BigInt(digits) * multiplier

  if (amount <= 0n || amount > MAX_AMOUNT) return null
  return amount
}

/**
 * Memformat nominal ke tampilan mata uang lokal.
 * Melempar galat bila nilai di luar rentang aman Number, supaya tidak
 * diam-diam kehilangan presisi.
 */
export function formatIDR(amount: bigint, locale: 'id' | 'en'): string {
  const asNumber = Number(amount)
  if (!Number.isSafeInteger(asNumber)) {
    throw new RangeError('Nominal di luar rentang tampilan yang aman')
  }

  const formatted = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-US', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(asNumber)

  // Intl memakai hyphen ASCII untuk nilai negatif ("-Rp 250.000"). Saldo
  // zakat bisa negatif bila penyaluran melebihi dana masuk (tidak
  // dilarang B6, karena B6 melarang amount negatif, bukan saldo). Tanda
  // minus tampilan diganti minus tipografis (DESIGN §6 butir 5) supaya
  // konsisten dengan daftar transaksi yang sudah memakai "−".
  return formatted.replace(/^-/, '−')
}
