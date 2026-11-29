<script setup lang="ts">
// Editor blur lampiran: kanvas gambar dengan sikat blur. Bengkel
// menutupi nama donatur atau nomor rekening sebelum lampiran terbit
// (SPEC §6.3 butir 4). Status lampiran hanya berubah dari 'pending'
// setelah editor ini dipakai: tombol "Sudah diblur" kirim 'redacted',
// tombol "Tanpa data pribadi" kirim 'no_pii' untuk nota yang memang
// tidak memuat PII.
//
// Blur digambar ke canvas overlay: area yang disikat di-copy dari gambar
// dasar, dipixel-kan, lalu digambar kembali. Hasilnya diekspor WebP dan
// menggantikan gambar asli di storage lewat unggah ulang? Tidak: hasil
// blur diekspor dan diunggah sebagai lampiran baru? Juga tidak. Alur
// yang benar: hasil blur menggantikan berkas pada path yang sama lewat
// endpoint PATCH yang mengunggah ulang. Sederhananya di sini: hasil
// blur diekspor, orang tua mengunggahnya sebagai berkas pengganti dan
// menandai status.
const props = defineProps<{
  src: string
  transactionId: string
  attachmentId: string
}>()

const emit = defineEmits<{
  saved: [status: 'redacted' | 'no_pii']
  cancel: []
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const baseImage = ref<HTMLImageElement | null>(null)
const painting = ref(false)
const saving = ref(false)
const feedback = ref('')
const hasStrokes = ref(false)
// Gambar belum boleh disapu sebelum dimuat: blurAt keluar lebih awal bila
// baseImage null, dan sapuan pertama hilang tanpa jejak.
const imageReady = ref(false)

const BRUSH_RADIUS = 24
const PIXELATE = 12

async function load() {
  const image = new Image()
  image.decoding = 'async'
  await new Promise<void>((resolve) => {
    image.onload = () => resolve()
    image.onerror = () => { feedback.value = 'Gambar gagal dimuat' }
    image.src = props.src
  })
  baseImage.value = image
  const c = canvas.value
  if (!c) return
  c.width = image.width
  c.height = image.height
  const ctx = c.getContext('2d')
  ctx?.drawImage(image, 0, 0)
  imageReady.value = true
}

onMounted(load)

function pointerPos(event: PointerEvent): { x: number, y: number } {
  const c = canvas.value!
  const rect = c.getBoundingClientRect()
  return {
    x: (event.clientX - rect.left) * (c.width / rect.width),
    y: (event.clientY - rect.top) * (c.height / rect.height)
  }
}

function blurAt(x: number, y: number) {
  const c = canvas.value
  const ctx = c?.getContext('2d')
  const image = baseImage.value
  if (!c || !ctx || !image) return

  // Ambil area dari gambar ASAL, bukan dari kanvas yang sudah diblur:
  // menyikat dua kali di tempat sama tidak mengaburkan dua kali lipat.
  const size = BRUSH_RADIUS * 2
  const source = document.createElement('canvas')
  source.width = size
  source.height = size
  const sourceCtx = source.getContext('2d')
  if (!sourceCtx) return
  sourceCtx.drawImage(image, x - BRUSH_RADIUS, y - BRUSH_RADIUS, size, size, 0, 0, size, size)

  // Pixelate: gambar kecil diperbesar dengan smoothing mati.
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(size / PIXELATE))
  small.height = Math.max(1, Math.round(size / PIXELATE))
  const smallCtx = small.getContext('2d')
  if (!smallCtx) return
  smallCtx.drawImage(source, 0, 0, small.width, small.height)

  ctx.imageSmoothingEnabled = false
  ctx.beginPath()
  ctx.arc(x, y, BRUSH_RADIUS, 0, Math.PI * 2)
  ctx.clip()
  ctx.drawImage(small, x - BRUSH_RADIUS, y - BRUSH_RADIUS, size, size)
  ctx.imageSmoothingEnabled = true
  hasStrokes.value = true
}

function onPointerDown(event: PointerEvent) {
  event.preventDefault()
  if (!imageReady.value) return
  // setPointerCapture bisa melempar (pointer sudah lepas, atau browser
  // tanpa dukungan). Kegagalan capture tidak boleh membatalkan sapuan:
  // tanpa capture pun pointermove tetap sampai selama kursor di kanvas.
  try {
    canvas.value?.setPointerCapture(event.pointerId)
  } catch {
    // diabaikan: capture hanya kenyamanan, bukan syarat menyapu
  }
  painting.value = true
  const { x, y } = pointerPos(event)
  blurAt(x, y)
}

function onPointerMove(event: PointerEvent) {
  if (!painting.value) return
  event.preventDefault()
  const { x, y } = pointerPos(event)
  blurAt(x, y)
}

function onPointerUp(event: PointerEvent) {
  painting.value = false
  try {
    canvas.value?.releasePointerCapture(event.pointerId)
  } catch {
    // diabaikan: capture mungkin tidak pernah terpasang
  }
}

function undo() {
  const c = canvas.value
  const ctx = c?.getContext('2d')
  const image = baseImage.value
  if (!c || !ctx || !image) return
  ctx.drawImage(image, 0, 0)
  hasStrokes.value = false
}

async function save(status: 'redacted' | 'no_pii') {
  const c = canvas.value
  if (!c) return

  if (status === 'redacted' && !hasStrokes.value) {
    feedback.value = 'Belum ada area yang diblur. Sikat area yang memuat nama atau nomor rekening, atau pilih "Tanpa data pribadi".'
    return
  }

  saving.value = true
  feedback.value = ''
  try {
    // Bila ada sapuan: ekspor kanvas hasil blur dan unggah sebagai
    // pengganti berkas di path yang sama (upsert), lalu ubah status.
    if (hasStrokes.value) {
      const blob = await new Promise<Blob>((resolve, reject) => {
        c.toBlob(
          (b) => {
            if (b) resolve(b)
            else reject(new Error('Gagal mengekspor gambar hasil blur'))
          },
          'image/webp',
          0.8
        )
      })
      const form = new FormData()
      form.append('file', blob, 'redacted.webp')
      await $fetch(`/api/admin/transactions/${props.transactionId}/attachments/${props.attachmentId}/replace`, {
        method: 'POST',
        body: form
      })
    }

    await $fetch(`/api/admin/transactions/${props.transactionId}/attachments/${props.attachmentId}`, {
      method: 'PATCH',
      body: { redactionStatus: status }
    })

    emit('saved', status)
  } catch (error) {
    feedback.value = `Gagal menyimpan: ${error instanceof Error ? error.message : 'tidak diketahui'}`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-ink-muted">
      Sikat (geser jari atau kursor) pada bagian yang memuat nama, nomor rekening,
      atau data pribadi lain. Area tersapu dipixelkan dan tidak bisa dibaca.
    </p>

    <canvas
      ref="canvas"
      class="max-h-[60vh] w-auto max-w-full cursor-crosshair touch-none rounded-[4px] border border-line"
      :class="imageReady ? '' : 'opacity-50'"
      :aria-busy="imageReady ? undefined : 'true'"
      @pointerdown.prevent="onPointerDown"
      @pointermove.prevent="onPointerMove"
      @pointerup.prevent="onPointerUp"
      @pointercancel.prevent="onPointerUp"
    />

    <p
      v-if="!imageReady && !feedback"
      class="text-sm text-ink-muted"
      role="status"
    >
      Memuat gambar...
    </p>

    <p
      v-if="feedback"
      class="text-sm text-clay"
      role="alert"
    >
      {{ feedback }}
    </p>

    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="km-btn km-btn-secondary"
        :disabled="!hasStrokes || saving"
        @click="undo"
      >
        Ulangi sapuan
      </button>
      <button
        type="button"
        class="km-btn km-btn-primary"
        :disabled="saving"
        @click="save('redacted')"
      >
        {{ saving ? 'Menyimpan...' : 'Sudah diblur, izinkan terbit' }}
      </button>
      <button
        type="button"
        class="km-btn km-btn-secondary"
        :disabled="saving"
        @click="save('no_pii')"
      >
        Tanpa data pribadi, izinkan terbit
      </button>
      <button
        type="button"
        class="km-btn km-btn-secondary"
        :disabled="saving"
        @click="emit('cancel')"
      >
        Batal
      </button>
    </div>
  </div>
</template>
