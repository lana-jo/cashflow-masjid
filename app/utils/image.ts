/**
 * Kompresi dan konversi gambar di browser (SPEC §6.3).
 * Canvas menghapus EXIF dan GPS sekaligus: piksel yang dibawa hanya
 * piksel gambarnya. Satu jalur kode untuk Vercel dan Cloudflare.
 *
 * Dua keluaran sesuai anggaran storage D17:
 *   asli      : sisi terpanjang 1600px, WebP q 0.8, target <= 150 KB
 *   thumbnail : sisi terpanjang 480px, WebP q 0.6, target <= 30 KB
 *
 * Dipanggil hanya dari app/, bukan server: canvas tidak ada di Node.
 */

export interface CompressedImage {
  blob: Blob
  width: number
  height: number
}

const ORIGINAL_MAX_EDGE = 1600
const THUMBNAIL_MAX_EDGE = 480
const ORIGINAL_QUALITY = 0.8
const THUMBNAIL_QUALITY = 0.6

async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Berkas bukan gambar yang bisa dibaca'))
      image.src = url
    })
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawScaled(image: HTMLImageElement, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas tidak tersedia di perangkat ini')
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

function toWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Gagal mengubah gambar menjadi WebP'))
      },
      'image/webp',
      quality
    )
  })
}

export async function compressForUpload(file: File): Promise<{
  original: CompressedImage
  thumbnail: CompressedImage
}> {
  const image = await loadImage(file)

  if (Math.min(image.width, image.height) < 400) {
    throw new Error('Gambar terlalu kecil: sisi terpendek minimal 400px')
  }

  const originalCanvas = drawScaled(image, ORIGINAL_MAX_EDGE)
  const thumbnailCanvas = drawScaled(image, THUMBNAIL_MAX_EDGE)

  const [originalBlob, thumbnailBlob] = await Promise.all([
    toWebp(originalCanvas, ORIGINAL_QUALITY),
    toWebp(thumbnailCanvas, THUMBNAIL_QUALITY)
  ])

  return {
    original: { blob: originalBlob, width: originalCanvas.width, height: originalCanvas.height },
    thumbnail: { blob: thumbnailBlob, width: thumbnailCanvas.width, height: thumbnailCanvas.height }
  }
}
