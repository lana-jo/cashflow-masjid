<script setup lang="ts">
// Shell admin. Guard di sisi server: bila sesi tidak sah, API admin
// mengembalikan 401 dan halaman ini tidak menampilkan data apa pun.
// Di 1024px ke atas: sidebar statis, pola sama dengan sisi publik.
// Di bawahnya: kepala ringkas; konten admin dipakai di desktop dengan
// form panjang, jadi nav bawah melayang sengaja tidak dipasang di sini.
const { data, status, error } = await useFetch('/api/admin/me', {
  lazy: true
})

const navItems = [
  { to: '/admin/transactions', label: 'Transaksi' },
  { to: '/admin/periods', label: 'Periode' },
  { to: '/admin/funds', label: 'Dana' },
  { to: '/admin/export', label: 'Ekspor' },
  { to: '/admin/settings', label: 'Pengaturan' }
]

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await navigateTo('/admin/login')
}
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <!-- Sidebar desktop: statis, tanpa blur, tanpa radius khusus. -->
    <aside
      class="fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-width) flex-col border-r border-line bg-surface px-5 py-6 lg:flex"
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

    <div class="lg:pl-(--sidebar-width)">
      <header class="border-b border-line bg-surface lg:hidden">
        <div class="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <NuxtLink
            to="/admin"
            class="font-serif text-lg"
          >
            Admin Keuangan
          </NuxtLink>

          <nav
            class="flex w-full flex-wrap items-center gap-x-4"
            aria-label="Navigasi admin"
          >
            <NuxtLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              class="inline-flex min-h-11 items-center text-base text-ink hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
              {{ item.label }}
            </NuxtLink>
          </nav>

          <button
            type="button"
            class="km-btn km-btn-secondary ml-auto"
            @click="logout"
          >
            Keluar
          </button>
        </div>
      </header>

      <main class="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:py-14">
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
