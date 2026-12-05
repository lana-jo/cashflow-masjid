<script setup lang="ts">
// Navigasi bawah melayang: satu-satunya elemen dengan blur dan radius-lg
// (DESIGN.md §4.6). Muncul hanya saat pengguna diam 600ms; saat
// menggulir, ke arah mana pun, tersembunyi. Saat field difokuskan,
// timer berhenti supaya nav tidak menutupi keyboard.
//
// Maksimum 4 tujuan langsung. Di 320px tiap item hanya dapat 64px, dan
// label terpanjang yang muat pada 11px sekitar 60px, jadi tujuan kelima
// masuk ke panel "Lainnya" (DESIGN §4.6 butir 1), bukan dipaksa muat.
type NavIcon = 'home' | 'report' | 'ledger' | 'donate' | 'settings' | 'periods' | 'funds' | 'export' | 'logout' | 'zakat' | 'import'

export interface FloatingNavItem {
  to: string
  icon: NavIcon
  label: string
  active: boolean
}

const props = defineProps<{
  items: FloatingNavItem[]
  more?: FloatingNavItem[]
  moreLabel?: string
  /** Admin: sidebar tampil dari 768px, jadi nav ini disembunyikan di atasnya. */
  admin?: boolean
}>()

const moreOpen = ref(false)

function closeMore() {
  moreOpen.value = false
}

function onMoreFocusout(event: FocusEvent) {
  const next = event.relatedTarget
  const current = event.currentTarget
  if (!(current instanceof Node) || !(next instanceof Node) || !current.contains(next)) closeMore()
}

watch(() => props.items, closeMore)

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
  closeMore()
  scheduleShow()
}

function onFocusIn(event: FocusEvent) {
  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    clearTimeout(idleTimer)
    hide()
    closeMore()
  }
}

function onFocusOut(event: FocusEvent) {
  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    scheduleShow()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && moreOpen.value) {
    closeMore()
  }
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('focusin', onFocusIn)
  document.addEventListener('focusout', onFocusOut)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  clearTimeout(idleTimer)
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('focusin', onFocusIn)
  document.removeEventListener('focusout', onFocusOut)
  document.removeEventListener('keydown', onKeydown)
})

const hasMore = computed(() => (props.more?.length ?? 0) > 0)
const moreActive = computed(() => props.more?.some((item) => item.active) ?? false)
</script>

<template>
  <nav
    class="km-floating-nav"
    :class="admin ? 'km-floating-nav-admin' : undefined"
    :data-hidden="hidden"
    :data-items="hasMore ? items.length + 1 : (items.length || 0)"
    aria-label="Navigasi utama"
  >
    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="km-floating-nav-item"
      :aria-current="item.active ? 'page' : undefined"
    >
      <AppIcon :name="item.icon" />
      {{ item.label }}
    </NuxtLink>

    <div
      v-if="hasMore"
      class="relative flex"
    >
      <button
        type="button"
        class="km-floating-nav-item w-full"
        :class="moreActive || moreOpen ? 'text-forest' : undefined"
        :aria-current="moreActive ? 'page' : undefined"
        aria-haspopup="true"
        :aria-expanded="moreOpen"
        aria-controls="floating-nav-more"
        @click="moreOpen = !moreOpen"
      >
        <AppIcon name="chevron-down" />
        {{ moreLabel ?? 'Lainnya' }}
      </button>

      <div
        v-show="moreOpen"
        id="floating-nav-more"
        class="absolute bottom-full right-0 mb-3 flex w-44 flex-col border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(26,24,21,0.12)]"
        @focusout="onMoreFocusout"
      >
        <NuxtLink
          v-for="item in more"
          :key="item.to"
          :to="item.to"
          class="flex min-h-11 items-center gap-3 px-4 text-base text-ink hover:text-forest focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest"
          :class="item.active ? 'font-semibold text-forest' : undefined"
          :aria-current="item.active ? 'page' : undefined"
          @click="closeMore"
        >
          <AppIcon :name="item.icon" />
          {{ item.label }}
        </NuxtLink>
      </div>
    </div>
  </nav>
</template>
