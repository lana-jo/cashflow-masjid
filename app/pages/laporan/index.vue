<script setup lang="ts">
// Daftar periode yang sudah terbit, terbaru dulu.
interface PeriodsResponse {
  periods: Array<{
    year_month: string
    published_at: string | null
    notes: string | null
  }>
}

const { t, locale } = useI18n()
const { data, error } = await useFetch<PeriodsResponse>('/api/public/report')

useHead({ title: () => t('nav.report') })

function monthLabel(ym: string): string {
  const date = new Date(`${ym}-01T00:00:00Z`)
  return new Intl.DateTimeFormat(locale.value === 'en' ? 'en-US' : 'id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date)
}
</script>

<template>
  <section class="flex flex-col gap-5">
    <header>
      <h1 class="font-serif text-3xl">
        {{ t('nav.report') }}
      </h1>
    </header>

    <p
      v-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('report.unavailable') }}
    </p>

    <div
      v-else-if="!data || data.periods.length === 0"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('report.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('report.empty_hint') }}
      </p>
    </div>

    <ul
      v-else
      class="flex flex-col gap-3"
    >
      <li
        v-for="period in data.periods"
        :key="period.year_month"
      >
        <NuxtLink
          :to="locale === 'en' ? `/en/laporan/${period.year_month}` : `/laporan/${period.year_month}`"
          class="block rounded-md border border-line bg-surface p-4 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          <p class="font-medium">
            {{ monthLabel(period.year_month) }}
          </p>
          <p
            v-if="period.notes"
            class="mt-1 text-sm text-ink-muted"
          >
            {{ period.notes }}
          </p>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
