<script setup lang="ts">
// Halaman per dana: saldo besar, grafik 12 bulan, dan riwayat bulanan.
// Angka dari view publik; bila database belum diisi, tampil keadaan kosong.
import { formatIDR } from '~~/shared/money'

interface FundResponse {
  fund: {
    fund_id: string
    code: string
    name: string
    name_en: string | null
    kind: string
    description: string | null
    balance: string
  }
  history: Array<{
    year_month: string
    opening_balance: string
    total_income: string
    total_expense: string
    closing_balance: string
  }>
}

const route = useRoute()
const localePath = useLocalePath()
const { t, locale } = useI18n()

const code = computed(() => String(route.params.code ?? ''))

const { data, error } = await useFetch<FundResponse>(() => `/api/public/funds/${code.value}`, {
  watch: [code]
})

useHead({ title: () => data.value?.fund.name ?? t('nav.report') })

const notFound = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 404
})

// 503 = Supabase belum dikonfigurasi. Konsisten dengan halaman publik lain:
// keadaan kosong, bukan "coba muat ulang" untuk masalah penyiapan.
const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

function amount(value: string): string {
  try {
    return formatIDR(BigInt(value), locale.value === 'en' ? 'en' : 'id')
  } catch {
    return value
  }
}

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
    <p class="text-sm text-ink-muted">
      <NuxtLink
        :to="localePath('/')"
        class="km-link"
      >
        {{ t('nav.home') }}
      </NuxtLink>
      / {{ data?.fund.name ?? code }}
    </p>

    <p
      v-if="notFound"
      class="km-notice"
    >
      <span class="font-medium">{{ t('fund.not_found') }}</span>
      <span class="mt-1 block text-sm text-ink-muted">{{ t('fund.not_found_hint') }}</span>
    </p>

    <div
      v-else-if="notConfigured"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('balances.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('balances.empty_hint') }}
      </p>
    </div>

    <p
      v-else-if="error"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('fund.unavailable') }}
    </p>

    <template v-else-if="data">
      <header class="flex flex-col gap-1">
        <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
          {{ locale === 'id' ? data.fund.name : data.fund.name_en ?? data.fund.name }}
        </h1>
        <p
          v-if="data.fund.description"
          class="max-w-prose text-base text-ink-muted"
        >
          {{ data.fund.description }}
        </p>
      </header>

      <!-- Saldo: tokoh utama halaman ini. -->
      <div>
        <p class="km-eyebrow">
          {{ t('fund.balance') }}
        </p>
        <p class="tnum km-amount-lg mt-1 sm:text-4xl">
          {{ amount(data.fund.balance) }}
        </p>
      </div>

      <div
        v-if="data.history.length >= 2"
        class="km-rule pt-5"
      >
        <h2 class="km-eyebrow">
          {{ t('fund.trend') }}
        </h2>
        <div class="mt-3">
          <TrendChart
            :history="data.history"
            :locale="locale === 'en' ? 'en' : 'id'"
          />
        </div>
      </div>

      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          {{ t('fund.history') }}
        </h2>
        <table class="mt-2 w-full border-collapse text-left text-sm">
          <caption class="sr-only">
            {{ t('fund.history') }}
          </caption>
          <thead>
            <tr class="border-b border-line-strong">
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('report.opening_month') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.income') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.expense') }}</th>
              <th scope="col" class="py-2 text-right font-medium">{{ t('report.closing') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in data.history"
              :key="row.year_month"
              class="border-b border-line"
            >
              <th scope="row" class="py-2.5 pr-4 font-normal">{{ monthLabel(row.year_month) }}</th>
              <td class="tnum py-2.5 pr-4 text-right text-forest">{{ amount(row.total_income) }}</td>
              <td class="tnum py-2.5 pr-4 text-right text-clay">− {{ amount(row.total_expense) }}</td>
              <td class="tnum py-2.5 text-right font-medium">{{ amount(row.closing_balance) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
