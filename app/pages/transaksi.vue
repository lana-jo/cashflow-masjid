<script setup lang="ts">
// Ledger transaksi terbit. Filter dana dan bulan; tidak ada nama donatur
// di data ini karena view publik tidak memuatnya. Di bawah 640px daftar
// berlabel; di atasnya tabel bergaris, bukan kartu.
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
  attachmentIds?: string[]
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

// Nominal pemasukan tampil apa adanya; pengeluaran memakai tanda minus
// tipografis, bukan hanya warna (DESIGN.md §6 butir 5).
function signedAmount(row: LedgerRow): string {
  const value = amount(row.amount)
  return isOutflow(row.type) ? `− ${value}` : value
}

function dayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  return new Intl.DateTimeFormat(locale.value === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date)
}
</script>

<template>
  <section class="flex flex-col gap-8">
    <header class="flex flex-col gap-1">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('nav.transactions') }}
      </h1>
      <p class="max-w-prose text-base text-ink-muted">
        {{ t('ledger.subtitle') }}
      </p>
    </header>

    <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
      <label class="km-field w-full sm:max-w-xs">
        <span class="km-label">{{ t('ledger.filter_fund') }}</span>
        <select
          v-model="selectedFund"
          class="km-input"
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

      <p
        v-if="data"
        class="text-sm text-ink-muted"
        aria-live="polite"
      >
        {{ t('ledger.shown', { shown: rows.length, total: data.total }) }}
      </p>
    </div>

    <div
      v-if="notConfigured"
      class="km-notice"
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
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('ledger.unavailable') }}
    </p>

    <div
      v-else-if="rows.length === 0"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('ledger.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('ledger.empty_hint') }}
      </p>
    </div>

    <!-- Daftar berlabel di bawah 768px; tabel di atasnya. Nominal tetap
         elemen paling menonjol (DESIGN.md §4.3). -->
    <ul
      v-else
      class="flex flex-col md:hidden"
    >
      <li
        v-for="row in rows"
        :key="row.transaction_id"
        class="border-b border-line py-3"
      >
        <p class="text-sm text-ink-muted">
          {{ dayLabel(row.occurred_on) }} · {{ categoryLabel(row) }}
        </p>
        <div class="mt-1 flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-base">{{ row.description || (typeLabel[row.type] ?? row.type) }}</span>
          <span
            class="tnum shrink-0 font-serif text-xl font-semibold"
            :class="isOutflow(row.type) ? 'text-clay' : 'text-ink'"
          >
            {{ signedAmount(row) }}
          </span>
        </div>
        <p class="mt-1 text-xs text-stone">
          {{ row.fund_code }} · {{ typeLabel[row.type] ?? row.type }}{{ row.method ? ` · ${row.method}` : '' }}
        </p>
        <!-- Bukti: thumbnail kecil, asli saat diklik. Tidak ada lampiran
             yang tampil bila bendahara belum menyelesaikan redaksi. -->
        <div
          v-if="row.attachmentIds?.length"
          class="mt-2 flex gap-2"
        >
          <a
            v-for="attachmentId in row.attachmentIds"
            :key="attachmentId"
            :href="`/api/public/attachments/${attachmentId}`"
            target="_blank"
            rel="noopener"
            class="block h-14 w-14 shrink-0"
            :aria-label="t('ledger.receipt')"
          >
            <img
              :src="`/api/public/attachments/${attachmentId}`"
              :alt="t('ledger.receipt')"
              class="h-14 w-14 object-cover"
              loading="lazy"
            >
          </a>
        </div>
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
          <td class="py-2.5 pr-4">{{ dayLabel(row.occurred_on) }}</td>
          <td class="py-2.5 pr-4">{{ row.fund_code }}</td>
          <td class="py-2.5 pr-4">{{ categoryLabel(row) }}</td>
          <td class="py-2.5 pr-4">
            {{ row.description || '-' }}
            <div
              v-if="row.attachmentIds?.length"
              class="mt-1 flex gap-2"
            >
              <a
                v-for="attachmentId in row.attachmentIds"
                :key="attachmentId"
                :href="`/api/public/attachments/${attachmentId}`"
                target="_blank"
                rel="noopener"
                class="block h-12 w-12"
                :aria-label="t('ledger.receipt')"
              >
                <img
                  :src="`/api/public/attachments/${attachmentId}`"
                  :alt="t('ledger.receipt')"
                  class="h-12 w-12 object-cover"
                  loading="lazy"
                >
              </a>
            </div>
          </td>
          <td
            class="tnum py-2.5 text-right"
            :class="isOutflow(row.type) ? 'text-clay' : 'text-ink'"
          >
            {{ signedAmount(row) }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
