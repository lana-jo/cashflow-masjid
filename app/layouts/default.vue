<script setup lang="ts">
// Layout publik: header dengan tautan antar halaman.
// Navigasi bawah melayang sengaja belum dipasang: prototipe di
// prototypes/floating-nav.html sudah diuji, tetapi memasangnya di sini
// tanpa melihat hasilnya (model ini tidak menerima gambar) berarti
// mengklaim sesuatu yang belum diverifikasi.
const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()

const links = computed(() => [
  { to: locale.value === 'en' ? '/en' : '/', label: t('nav.home') },
  { to: locale.value === 'en' ? '/en/laporan' : '/laporan', label: t('nav.report') },
  { to: locale.value === 'en' ? '/en/transaksi' : '/transaksi', label: t('nav.transactions') },
  { to: locale.value === 'en' ? '/en/donasi' : '/donasi', label: t('nav.donate') }
])
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <header class="border-b border-line bg-surface">
      <nav
        class="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6"
        aria-label="Navigasi utama"
      >
        <NuxtLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="inline-flex min-h-11 items-center text-base text-ink hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          {{ link.label }}
        </NuxtLink>

        <NuxtLink
          :to="switchLocalePath(locale === 'id' ? 'en' : 'id')"
          class="ml-auto inline-flex min-h-11 items-center rounded-sm border border-line-strong px-3 text-sm text-forest hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          {{ locale === 'id' ? 'English' : 'Indonesia' }}
        </NuxtLink>
      </nav>
    </header>

    <main class="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <slot />
    </main>
  </div>
</template>
