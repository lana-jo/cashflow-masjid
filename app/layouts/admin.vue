<script setup lang="ts">
// Shell admin. Guard di sisi server: bila sesi tidak sah, API admin
// mengembalikan 401 dan halaman ini tidak menampilkan data apa pun.
// Sidebar dari 768px ke atas (tablet sampai desktop terbesar); di
// bawahnya nav bawah melayang sama dengan publik. Dengan 5 tujuan, empat
// terpenting menjadi item langsung dan sisanya masuk panel "Lainnya"
// (DESIGN §4.6 butir 1: 320px hanya muat 4 item berlabel).
import type { FloatingNavItem } from '~~/app/components/FloatingNav.vue'

const { data, status, error } = await useFetch('/api/admin/me', {
  lazy: true
})

type AdminIcon = 'ledger' | 'periods' | 'funds' | 'zakat' | 'export' | 'import' | 'settings'

const navItems: Array<{ to: string, icon: AdminIcon, label: string }> = [
  { to: '/admin/transactions', icon: 'ledger', label: 'Transaksi' },
  { to: '/admin/periods', icon: 'periods', label: 'Periode' },
  { to: '/admin/funds', icon: 'funds', label: 'Dana' },
  { to: '/admin/zakat', icon: 'zakat', label: 'Zakat' },
  { to: '/admin/import', icon: 'import', label: 'Impor' },
  { to: '/admin/export', icon: 'export', label: 'Ekspor' },
  { to: '/admin/settings', icon: 'settings', label: 'Pengaturan' }
]

const route = useRoute()
const isActive = (to: string) => route.path.startsWith(to)

const primaryNav = computed<FloatingNavItem[]>(() =>
  navItems.slice(0, 4).map((item) => ({ ...item, active: isActive(item.to) }))
)
const moreNav = computed<FloatingNavItem[]>(() =>
  navItems.slice(4).map((item) => ({ ...item, active: isActive(item.to) }))
)

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await navigateTo('/admin/login')
}
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <!-- Sidebar: statis, tanpa blur, tanpa radius khusus. -->
    <aside
      class="fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-width) flex-col border-r border-line bg-surface px-5 py-6 md:flex"
    >
      <NuxtLink
        to="/admin"
        class="flex items-center gap-3 text-ink"
      >
        <svg
          class="h-8 w-8 text-forest"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path d="M4 20V11l8-6 8 6v9" />
          <path d="M10 20v-5h4v5" />
        </svg>
        <span>
          <span class="block font-serif text-lg leading-tight">Admin Keuangan</span>
          <span class="block text-xs text-ink-muted">Panel bendahara</span>
        </span>
      </NuxtLink>

      <nav
        class="mt-8 flex flex-col gap-1"
        aria-label="Navigasi admin"
      >
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex min-h-11 items-center gap-3 rounded-md px-3 text-base text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          active-class="bg-forest/10 font-semibold text-forest"
        >
          <AppIcon :name="item.icon" />
          {{ item.label }}
        </NuxtLink>
      </nav>

      <NuxtLink
        to="/"
        class="mt-auto inline-flex min-h-11 items-center self-start text-sm text-ink-muted hover:text-forest"
      >
        Halaman publik
      </NuxtLink>
      <button
        type="button"
        class="km-btn km-btn-secondary mt-3"
        @click="logout"
      >
        Keluar
      </button>
    </aside>

    <div class="md:pl-(--sidebar-width)">
      <header class="border-b border-line bg-surface md:hidden">
        <div class="flex w-full items-center gap-3 px-4 py-3 sm:px-6">
          <NuxtLink
            to="/admin"
            class="min-w-0 truncate font-serif text-base sm:text-lg"
          >
            Admin Keuangan
          </NuxtLink>
        </div>
      </header>

      <main class="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:px-6 sm:py-8 md:py-14 md:pb-14">
        <p
          v-if="status === 'pending'"
          class="text-ink-muted"
        >
          Memeriksa sesi...
        </p>

        <div
          v-else-if="error"
          class="km-notice km-notice-error"
        >
          <p class="font-medium text-clay">
            Sesi berakhir
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Masukkan email dan kata sandi untuk melanjutkan.
          </p>
          <NuxtLink
            to="/admin/login"
            class="km-btn km-btn-primary mt-3"
          >
            Masuk
          </NuxtLink>
        </div>

        <div v-else-if="data">
          <slot />
        </div>
      </main>
    </div>

    <FloatingNav
      :items="primaryNav"
      :more="moreNav"
      admin
    />
  </div>
</template>
