<script setup lang="ts">
// Halaman pembuktian i18n untuk M0. Angka dan saldo belum ada karena
// belum tersambung ke database; jangan isi dengan angka contoh.
const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()

useHead({ title: () => t('home.title') })
</script>

<template>
  <section class="flex flex-col gap-4">
    <p class="font-mono text-sm text-ink-muted">
      locale: {{ locale }}
    </p>

    <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
      {{ t('home.title') }}
    </h1>

    <p class="max-w-prose text-base text-ink-muted">
      {{ t('home.subtitle') }}
    </p>

    <p class="max-w-prose border-l-2 border-line-strong pl-4 text-base text-ink-muted">
      Belum ada transaksi tercatat. Sisi admin dan database dibangun pada M1 sampai M3.
    </p>

    <nav class="flex gap-2" aria-label="nav">
      <NuxtLink
        :to="switchLocalePath(locale === 'id' ? 'en' : 'id')"
        class="inline-flex min-h-11 items-center rounded-md border border-line-strong px-4 text-base text-forest hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      >
        {{ locale === 'id' ? 'English' : 'Indonesia' }}
      </NuxtLink>
    </nav>
  </section>
</template>
