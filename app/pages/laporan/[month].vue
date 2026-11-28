<script setup lang="ts">
// Laporan satu bulan: saldo awal, pemasukan, pengeluaran, saldo akhir per dana.
// Dicetak dari snapshot yang dibuat close_period(), bukan hitung ulang,
// sehingga angka yang terbit tidak berubah.
import { formatIDR } from '~~/shared/money'
interface ReportResponse {
  funds: Array<{
    year_month: string
    code: string
    name: string
    name_en: string | null
    kind: string
    opening_balance: string
    total_income: string
    total_expense: string
    closing_balance: string
  }>
}

const route = useRoute()

const { t, locale } = useI18n()

const month = computed(() => {
  const value = String(route.params.month ?? '')
  return /^\d{4}-\d{2}$/.test(value) ? value : ''
})

const { data, error } = await useFetch<ReportResponse>(() => `/api/public/report?month=${month.value}`, {
  watch: [month]
})

useHead({
  title: () => month.value ? `Laporan ${month.value}` : 'Laporan'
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

const totalIncome = computed(() =>
  (data.value?.funds ?? []).reduce((sum, fund) => sum + BigInt(fund.total_income), 0n)
)
const totalExpense = computed(() =>
  (data.value?.funds ?? []).reduce((sum, fund) => sum + BigInt(fund.total_expense), 0n)
)
</script>

<template>
  <section class="report flex flex-col gap-6">
    <header class="flex flex-col gap-1">
      <p class="text-sm text-ink-muted">
        <NuxtLink
          :to="locale === 'en' ? '/en/laporan' : '/laporan'"
          class="text-forest hover:underline"
        >
          Laporan
        </NuxtLink>
        / {{ monthLabel(month) }}
      </p>
      <h1 class="font-serif text-3xl">
        Laporan Keuangan {{ monthLabel(month) }}
      </h1>
    </header>

    <p
      v-if="!month"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('report.month_not_found') }}
    </p>

    <p
      v-else-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('report.month_not_found') }}
    </p>

    <div
      v-else-if="!data || data.funds.length === 0"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('report.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('report.not_published') }}
      </p>
    </div>

    <template v-else>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="rounded-md border border-line bg-surface p-4">
          <p class="text-sm text-ink-muted">
            {{ t('report.total_income') }}
          </p>
          <p class="tnum mt-1 font-serif text-xl text-forest">
            {{ amount(totalIncome.toString()) }}
          </p>
        </div>
        <div class="rounded-md border border-line bg-surface p-4">
          <p class="text-sm text-ink-muted">
            {{ t('report.total_expense') }}
          </p>
          <p class="tnum mt-1 font-serif text-xl text-clay">
            {{ amount(totalExpense.toString()) }}
          </p>
        </div>
      </div>

      <table class="w-full border-collapse text-left text-sm">
        <caption class="sr-only">
          {{ t('report.per_fund', { month: monthLabel(month) }) }}
        </caption>
        <thead>
          <tr class="border-b border-line-strong">
            <th scope="col" class="py-2 pr-4 font-medium">{{ t('report.fund') }}</th>
            <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.opening') }}</th>
            <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.income') }}</th>
            <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.expense') }}</th>
            <th scope="col" class="py-2 text-right font-medium">{{ t('report.closing') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="fund in data.funds"
            :key="fund.code"
            class="border-b border-line"
          >
            <th scope="row" class="py-2 pr-4 font-normal">
              {{ locale === 'id' ? fund.name : fund.name_en ?? fund.name }}
            </th>
            <td class="tnum py-2 pr-4 text-right">{{ amount(fund.opening_balance) }}</td>
            <td class="tnum py-2 pr-4 text-right text-forest">{{ amount(fund.total_income) }}</td>
            <td class="tnum py-2 pr-4 text-right text-clay">{{ amount(fund.total_expense) }}</td>
            <td class="tnum py-2 text-right font-medium">{{ amount(fund.closing_balance) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </section>
</template>

<style scoped>
@media print {
  .report {
    gap: 12px;
  }
}
</style>
