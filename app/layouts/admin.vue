<script setup lang="ts">
// Shell admin. Guard di sisi server: bila sesi tidak sah, API admin
// mengembalikan 401 dan halaman ini tidak menampilkan data apa pun.
// Sidebar dari 768px ke atas (tablet sampai desktop terbesar); di
// bawahnya kepala ringkas dengan menu kontekstual. Nav bawah melayang
// sengaja tidak dipasang di admin: form panjang butuh tombol simpan
// lengkat, bukan pil nav.
const { data, status, error } = await useFetch('/api/admin/me', {
  lazy: true
})

const navItems = [
  { to: '/admin/transactions', icon: 'ledger' as const, label: 'Transaksi' },
  { to: '/admin/periods', icon: 'periods' as const, label: 'Periode' },
  { to: '/admin/funds', icon: 'funds' as const, label: 'Dana' },
  { to: '/admin/export', icon: 'export' as const, label: 'Ekspor' },
  { to: '/admin/settings', icon: 'settings' as const, label: 'Pengaturan' }
]

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await navigateTo('/admin/login')
}

// Menu dikendalikan state, bukan hover murni: ketukan dan keyboard sama
//-sama membuka, Escape dan fokus yang keluar menutup.
const menuOpen = ref(false)

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') menuOpen.value = false
}

function onMenuFocusout(event: FocusEvent) {
  const next = event.relatedTarget
  const current = event.currentTarget
  if (!(current instanceof Node) || !(next instanceof Node) || !current.contains(next)) {
    menuOpen.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <!-- Sidebar desktop: statis, tanpa blur, tanpa radius khusus. -->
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

          <!-- Menu kontekstual: pindah halaman tanpa menggeser judul dan
               tombol keluar dari tempatnya di kepala yang ringkas. -->
          <nav
            class="relative ml-auto"
            aria-label="Navigasi admin"
          >
            <button
              type="button"
              class="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
              aria-haspopup="true"
              :aria-expanded="menuOpen"
              aria-controls="admin-nav-panel"
              @click="menuOpen = !menuOpen"
              @keydown="onMenuKeydown"
            >
              Menu
              <AppIcon
                name="chevron-down"
                :size="14"
              />
            </button>
            <div
              v-show="menuOpen"
              id="admin-nav-panel"
              class="absolute right-0 top-full z-40 flex w-44 flex-col border border-line bg-surface py-1"
              @keydown="onMenuKeydown"
              @focusout="onMenuFocusout"
            >
              <NuxtLink
                v-for="item in navItems"
                :key="item.to"
                :to="item.to"
                class="flex min-h-11 items-center gap-3 px-4 text-base text-ink hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                active-class="bg-forest/10 font-semibold text-forest"
                @click="menuOpen = false"
              >
                <AppIcon :name="item.icon" />
                {{ item.label }}
              </NuxtLink>
            </div>
          </nav>

          <button
            type="button"
            class="km-btn km-btn-secondary shrink-0"
            @click="logout"
          >
            Keluar
          </button>
        </div>
      </header>

      <main class="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 md:py-14">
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
  </div>
</template>
