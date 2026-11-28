<script setup lang="ts">
// Shell admin. Guard di sisi server: bila sesi tidak sah, API admin
// mengembalikan 401 dan halaman ini tidak menampilkan data apa pun.
const { data, status, error } = await useFetch('/api/admin/me', {
  lazy: true
})

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await navigateTo('/admin/login')
}
</script>

<template>
  <div class="min-h-dvh bg-paper">
    <header class="border-b border-line bg-surface">
      <div class="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <NuxtLink to="/admin" class="font-serif text-lg">
          Admin Keuangan
        </NuxtLink>

        <nav
          class="flex flex-wrap items-center gap-x-4"
          aria-label="Navigasi admin"
        >
          <NuxtLink
            v-for="item in [
              { to: '/admin/transactions', label: 'Transaksi' },
              { to: '/admin/periods', label: 'Periode' },
              { to: '/admin/funds', label: 'Dana' },
              { to: '/admin/export', label: 'Ekspor' },
              { to: '/admin/settings', label: 'Pengaturan' }
            ]"
            :key="item.to"
            :to="item.to"
            class="inline-flex min-h-11 items-center text-base text-ink hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <button
          type="button"
          class="ml-auto min-h-11 rounded-md border border-line-strong px-4 text-base text-forest hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          @click="logout"
        >
          Keluar
        </button>
      </div>
    </header>

    <main class="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <p
        v-if="status === 'pending'"
        class="text-ink-muted"
      >
        Memeriksa sesi...
      </p>

      <div
        v-else-if="error"
        class="rounded-md border border-clay bg-surface p-4"
      >
        <p class="font-medium text-clay">
          Sesi berakhir
        </p>
        <p class="mt-1 text-sm text-ink-muted">
          Masukkan email dan kata sandi untuk melanjutkan.
        </p>
        <NuxtLink
          to="/admin/login"
          class="mt-3 inline-flex min-h-11 items-center rounded-md bg-forest px-4 text-white hover:bg-forest-strong"
        >
          Masuk
        </NuxtLink>
      </div>

      <div v-else-if="data">
        <slot />
      </div>
    </main>
  </div>
</template>
