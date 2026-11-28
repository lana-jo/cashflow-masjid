<script setup lang="ts">
// Daftar periode yang sudah terbit, terbaru dulu. Bulan adalah tautan;
// catatan periode tampil di bawah nama bulan, bukan di kartu terpisah.
interface PeriodsResponse {
  periods: Array<{
    year_month: string
    published_at: string | null
    notes: string | null
  }>
}

const { t, locale } = useI18n()
const localePath = useLocalePath()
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
  <section class="flex flex-col gap-8">
    <header class="flex flex-col gap-1">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('nav.report') }}
      </h1>
    </header>

    <p
      v-if="error"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('report.unavailable') }}
    </p>

    <div
      v-else-if="!data || data.periods.length === 0"
      class="km-notice"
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
      class="flex flex-col"
    >
      <li
        v-for="period in data.periods"
        :key="period.year_month"
        class="border-b border-line"
      >
        <NuxtLink
          :to="localePath(`/laporan/${period.year_month}`)"
          class="flex min-h-14 items-baseline justify-between gap-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest"
        >
          <span class="min-w-0">
            <span class="block font-serif text-xl">{{ monthLabel(period.year_month) }}</span>
            <span
              v-if="period.notes"
              class="mt-0.5 block text-sm text-ink-muted"
            >
              {{ period.notes }}
            </span>
          </span>
          <span
            class="km-status km-status-published shrink-0"
          >
            <span
              class="km-status-dot"
              aria-hidden="true"
            />
            Terbit
          </span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
