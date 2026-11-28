<script setup lang="ts">
// Navigasi bawah melayang: satu-satunya elemen dengan blur dan radius-lg
// (DESIGN.md §4.6). Muncul hanya saat pengguna diam 600ms; saat
// menggulir, ke arah mana pun, tersembunyi. Saat field difokuskan,
// timer berhenti supaya nav tidak menutupi keyboard.
const route = useRoute()
const localePath = useLocalePath()
const { t } = useI18n()

const hidden = ref(false)
let idleTimer: ReturnType<typeof setTimeout> | undefined

function show() {
  hidden.value = false
}

function hide() {
  hidden.value = true
}

function scheduleShow() {
  clearTimeout(idleTimer)
  idleTimer = setTimeout(show, 600)
}

function onScroll() {
  hide()
  scheduleShow()
}

function onFocusIn(event: FocusEvent) {
  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    clearTimeout(idleTimer)
    hide()
  }
}

function onFocusOut(event: FocusEvent) {
  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    scheduleShow()
  }
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
})

onBeforeUnmount(() => {
  clearTimeout(idleTimer)
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('focusin', onFocusIn)
  document.removeEventListener('focusout', onFocusOut)
})

// path tanpa prefix locale, untuk menentukan item aktif
const activePath = computed(() => route.path.replace(/^\/en(?=\/|$)/, '') || '/')
const items = computed(() => [
  { to: localePath('/'), icon: 'home' as const, label: t('nav.home'), match: (path: string) => path === '/' },
  { to: localePath('/laporan'), icon: 'report' as const, label: t('nav.report'), match: (path: string) => path.startsWith('/laporan') },
  { to: localePath('/transaksi'), icon: 'ledger' as const, label: t('nav.transactions'), match: (path: string) => path === '/transaksi' },
  { to: localePath('/donasi'), icon: 'donate' as const, label: t('nav.donate'), match: (path: string) => path === '/donasi' }
])
</script>

<template>
  <nav
    class="km-floating-nav"
    :data-hidden="hidden"
    aria-label="Navigasi utama"
  >
    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="km-floating-nav-item"
      :aria-current="item.match(activePath) ? 'page' : undefined"
    >
      <AppIcon :name="item.icon" />
      {{ item.label }}
    </NuxtLink>
  </nav>
</template>
