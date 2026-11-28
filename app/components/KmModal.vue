<script setup lang="ts">
// Modal admin: <dialog>-style overlay semantik. Fokus masuk ke field
// pertama saat buka dan kembali ke pemicu saat tutup; Tab dipagari di
// dalam panel (focus trap); Escape menutup dari mana pun; klik backdrop
// menutup. Lebar mengikuti isi; di HP memenuhi lebar layar dengan jarak
// 16px, bukan full-screen.
const props = defineProps<{
  open: boolean
  title: string
}>()

const emit = defineEmits<{
  close: []
}>()

const panel = ref<HTMLDivElement | null>(null)
let trigger: HTMLElement | null = null

function focusables(): HTMLElement[] {
  if (!panel.value) return []
  return Array.from(panel.value.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input, select, textarea, [tabindex]:not([tabindex="-1"])'
  ))
}

function onKeydown(event: KeyboardEvent) {
  if (!props.open) return
  if (event.key === 'Escape') {
    emit('close')
    return
  }
  if (event.key !== 'Tab') return
  const nodes = focusables()
  if (nodes.length === 0) return
  const first = nodes[0]!
  const last = nodes[nodes.length - 1]!
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => props.open, (value) => {
  if (value) {
    trigger = document.activeElement as HTMLElement | null
    document.addEventListener('keydown', onKeydown)
    requestAnimationFrame(() => {
      // Field pertama dulu, baru tombol: modal isian tidak harus melewati
      // tombol tutup sebelum bisa mengetik.
      const field = panel.value?.querySelector<HTMLElement>('input, select, textarea')
      const target = field ?? panel.value?.querySelector<HTMLElement>('button')
      target?.focus()
    })
  } else {
    document.removeEventListener('keydown', onKeydown)
    trigger?.focus()
    trigger = null
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 px-4 pb-4 sm:items-center sm:pb-0"
      @click.self="emit('close')"
    >
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        class="max-h-[calc(100dvh-32px)] w-full overflow-y-auto border border-line bg-surface shadow-[0_8px_32px_rgba(26,24,21,0.18)] sm:max-w-lg"
      >
        <div class="flex items-center justify-between gap-4 border-b border-line px-4 py-3 sm:px-5">
          <h2 class="font-serif text-lg">
            {{ title }}
          </h2>
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            aria-label="Tutup"
            @click="emit('close')"
          >
            <svg
              class="km-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div class="px-4 py-4 sm:px-5">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
