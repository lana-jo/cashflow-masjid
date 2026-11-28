<script setup lang="ts">
// Ledger transaksi terbit. Filter dana dan bulan; tidak ada nama donatur
// di data ini karena view publik tidak memuatnya.
import { formatIDR } from '~~/shared/money'

interface LedgerRow {
  transaction_id: string
  fund_code: string
  category_name: string
  category_name_en: string | null
  type: string
  amount: string
  occurred_on: string
  description: string
  method: string | null
}

interface LedgerResponse {
  transactions: LedgerRow[]
  total: number
  limit: number
  offset: number
}

interface BalancesResponse {
  funds: Array<{ code: string, name: string, name_en: string | null }>
}

const { t, locale } = useI18n()
const selectedFund = ref('')

const { data: balances } = await useFetch<BalancesResponse>('/api/public/balances')

const { data, error } = await useFetch<LedgerResponse>('/api/public/transactions', {
  query: computed(() => ({
    limit: 50,
    ...(selectedFund.value ? { fundCode: selectedFund.value } : {})
  })),
  watch: [selectedFund]
})

useHead({ title: () => t('nav.transactions') })

const rows = computed(() => data.value?.transactions ?? [])

// 503 berarti Supabase belum dikonfigurasi, bukan data hilang. Dibedakan
// supaya pengunjung tidak melihat "coba muat ulang" untuk masalah penyiapan.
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

function categoryLabel(row: LedgerRow): string {
  return locale.value === 'en' ? row.category_name_en ?? row.category_name : row.category_name
}

const typeLabel = computed<Record<string, string>>(() => ({
  income: t('ledger.type_income'),
  expense: t('ledger.type_expense'),
  opening: t('ledger.type_opening'),
  transfer_in: t('ledger.type_transfer_in'),
  transfer_out: t('ledger.type_transfer_out')
}))

function isOutflow(type: string): boolean {
  return type === 'expense' || type === 'transfer_out'
}
</script>

<template>
  <section class="flex flex-col gap-5">
    <header>
      <h1 class="font-serif text-3xl">
        {{ t('nav.transactions') }}
      </h1>
      <p class="mt-1 text-base text-ink-muted">
        {{ t('ledger.subtitle') }}
      </p>
    </header>

    <label class="flex flex-col gap-1 sm:max-w-xs">
      <span class="text-sm text-ink-muted">{{ t('ledger.filter_fund') }}</span>
      <select
        v-model="selectedFund"
        class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      >
        <option value="">
          {{ t('ledger.all_funds') }}
        </option>
        <option
          v-for="fund in balances?.funds ?? []"
          :key="fund.code"
          :value="fund.code"
        >
          {{ locale === 'en' ? fund.name_en ?? fund.name : fund.name }}
        </option>
      </select>
    </label>

    <div
      v-if="notConfigured"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('ledger.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('ledger.empty_hint') }}
      </p>
    </div>

    <p
      v-else-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('ledger.unavailable') }}
    </p>

    <div
      v-else-if="rows.length === 0"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('ledger.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('ledger.empty_hint') }}
      </p>
    </div>

    <!-- Daftar berlabel di bawah 640px; tabel di atasnya. -->
    <ul
      v-else
      class="flex flex-col gap-2 md:hidden"
    >
      <li
        v-for="row in rows"
        :key="row.transaction_id"
        class="rounded-md border border-line bg-surface p-3"
      >
        <div class="flex items-start justify-between gap-2">
          <span class="text-sm text-ink-muted">{{ typeLabel[row.type] ?? row.type }}</span>
          <span
            class="tnum font-medium"
            :class="isOutflow(row.type) ? 'text-clay' : 'text-forest'"
          >
            {{ amount(row.amount) }}
          </span>
        </div>
        <p class="mt-1 text-sm">
          {{ row.description || categoryLabel(row) }}
        </p>
        <p class="mt-1 text-xs text-stone">
          {{ row.fund_code }} · {{ categoryLabel(row) }} · {{ row.occurred_on }}
        </p>
      </li>
    </ul>

    <table
      v-if="rows.length > 0"
      class="hidden w-full border-collapse text-left text-sm md:table"
    >
      <caption class="sr-only">
        {{ t('ledger.caption') }}
      </caption>
      <thead>
        <tr class="border-b border-line-strong">
          <th scope="col" class="py-2 pr-4 font-medium">{{ t('ledger.date') }}</th>
          <th scope="col" class="py-2 pr-4 font-medium">{{ t('ledger.fund') }}</th>
          <th scope="col" class="py-2 pr-4 font-medium">{{ t('ledger.category') }}</th>
          <th scope="col" class="py-2 pr-4 font-medium">{{ t('ledger.description') }}</th>
          <th scope="col" class="py-2 text-right font-medium">{{ t('ledger.amount') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.transaction_id"
          class="border-b border-line"
        >
          <td class="py-2 pr-4">{{ row.occurred_on }}</td>
          <td class="py-2 pr-4">{{ row.fund_code }}</td>
          <td class="py-2 pr-4">{{ categoryLabel(row) }}</td>
          <td class="py-2 pr-4">{{ row.description || '-' }}</td>
          <td
            class="tnum py-2 text-right"
            :class="isOutflow(row.type) ? 'text-clay' : 'text-forest'"
          >
            {{ amount(row.amount) }}
          </td>
        </tr>
      </tbody>
    </table>

    <p
      v-if="data && data.total > rows.length"
      class="text-sm text-ink-muted"
    >
      {{ t('ledger.showing', { shown: rows.length, total: data.total }) }}
    </p>
  </section>
</template>
