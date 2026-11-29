<script setup lang="ts">
// Laporan satu bulan: saldo akhir dulu, lalu ringkasan masuk/keluar,
// lalu tabel per dana. Hierarki mengikuti DESIGN.md §5: angka paling
// kuat, judul kedua. Dicetak dari snapshot close_period(), bukan hitung
// ulang, sehingga angka yang terbit tidak berubah.
import { formatIDR } from '~~/shared/money'
import { formatYearMonth } from '~~/shared/year-month'
interface ReportResponse {
  month?: string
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
  distributions?: Array<{
    distribution_id: string
    fund_code: string
    asnaf: string
    amount: string
    distributed_on: string
  }>
}

const route = useRoute()
const localePath = useLocalePath()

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
  return formatYearMonth(ym, locale.value === 'en' ? 'en-US' : 'id-ID')
}

const totalIncome = computed(() =>
  (data.value?.funds ?? []).reduce((sum, fund) => sum + BigInt(fund.total_income), 0n)
)
const totalExpense = computed(() =>
  (data.value?.funds ?? []).reduce((sum, fund) => sum + BigInt(fund.total_expense), 0n)
)
const totalClosing = computed(() =>
  (data.value?.funds ?? []).reduce((sum, fund) => sum + BigInt(fund.closing_balance), 0n)
)

// Penyaluran dikelompokkan per asnaf. Nama mustahik sengaja tidak ada
// di data ini; laporan jamaah hanya perlu tahu berapa per golongan.
const distributions = computed(() => data.value?.distributions ?? [])

interface AsnafGroup { asnaf: string, count: number, total: string }

const distributionByAsnaf = computed<AsnafGroup[]>(() => {
  const groups = new Map<string, { count: number, total: bigint }>()
  for (const row of distributions.value) {
    const current = groups.get(row.asnaf) ?? { count: 0, total: 0n }
    current.count += 1
    current.total += BigInt(row.amount)
    groups.set(row.asnaf, current)
  }
  return [...groups.entries()]
    .map(([asnaf, value]) => ({ asnaf, count: value.count, total: value.total.toString() }))
    .sort((a, b) => a.asnaf.localeCompare(b.asnaf))
})

const asnafNames: Record<string, { id: string, en: string }> = {
  fakir: { id: 'Fakir', en: 'Fakir' },
  miskin: { id: 'Miskin', en: 'Miskin' },
  amil: { id: 'Amil', en: 'Amil' },
  muallaf: { id: 'Muallaf', en: 'Muallaf' },
  riqab: { id: 'Riqab', en: 'Riqab' },
  gharim: { id: 'Gharim', en: 'Gharim' },
  fisabilillah: { id: 'Fisabilillah', en: 'Fisabilillah' },
  ibnu_sabil: { id: 'Ibnu sabil', en: 'Ibnu sabil' }
}

function asnafLabel(value: string): string {
  const entry = asnafNames[value]
  if (!entry) return value
  return locale.value === 'en' ? entry.en : entry.id
}

// PDF dibuat dari dialog cetak browser (Ctrl/Cmd+P memakai stylesheet
// A4 di bawah), bukan pustaka PDF: tidak menambah dependensi, dan
// pengguna bisa memilih "Simpan sebagai PDF".
function printReport() {
  window.print()
}
</script>

<template>
  <section class="report flex flex-col gap-8">
    <header class="flex flex-col gap-1">
      <p class="text-sm text-ink-muted">
        <NuxtLink
          :to="localePath('/laporan')"
          class="km-link"
        >
          Laporan
        </NuxtLink>
        / {{ monthLabel(month) }}
      </p>
      <h1 class="font-serif text-2xl sm:text-3xl">
        Laporan Keuangan {{ monthLabel(month) }}
      </h1>
      <button
        v-if="data && data.funds.length > 0"
        type="button"
        class="km-btn km-btn-secondary no-print mt-2 self-start"
        @click="printReport"
      >
        Cetak / simpan PDF
      </button>
    </header>

    <p
      v-if="!month"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('report.month_not_found') }}
    </p>

    <p
      v-else-if="error"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('report.month_not_found') }}
    </p>

    <div
      v-else-if="!data || data.funds.length === 0"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('report.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('report.not_published') }}
      </p>
    </div>

    <template v-else>
      <!-- Saldo akhir: tokoh utama halaman (DESIGN.md §5). -->
      <div>
        <p class="km-eyebrow">
          {{ t('report.closing') }}
        </p>
        <p class="tnum km-amount-lg mt-1 sm:text-4xl">
          {{ amount(totalClosing.toString()) }}
        </p>
        <div class="mt-3 flex flex-wrap gap-x-8 gap-y-2">
          <p class="tnum text-sm">
            <span class="text-ink-muted">{{ t('report.total_income') }}: </span>
            <span class="font-semibold text-forest">{{ amount(totalIncome.toString()) }}</span>
          </p>
          <p class="tnum text-sm">
            <span class="text-ink-muted">{{ t('report.total_expense') }}: </span>
            <span class="font-semibold text-clay">− {{ amount(totalExpense.toString()) }}</span>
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
            <th scope="row" class="py-2.5 pr-4 font-normal">
              {{ locale === 'id' ? fund.name : fund.name_en ?? fund.name }}
            </th>
            <td class="tnum py-2.5 pr-4 text-right">{{ amount(fund.opening_balance) }}</td>
            <td class="tnum py-2.5 pr-4 text-right text-forest">{{ amount(fund.total_income) }}</td>
            <td class="tnum py-2.5 pr-4 text-right text-clay">− {{ amount(fund.total_expense) }}</td>
            <td class="tnum py-2.5 text-right font-medium">{{ amount(fund.closing_balance) }}</td>
          </tr>
        </tbody>
      </table>

      <!-- Penyaluran zakat bulan ini. Nama mustahik tidak pernah tampil
           (data pribadi); ringkasan per asnaf sudah cukup untuk jamaah. -->
      <div
        v-if="distributions.length > 0"
        class="km-rule pt-5"
      >
        <h2 class="km-eyebrow">
          {{ t('report.zakat_title') }}
        </h2>
        <p class="mt-1 text-sm text-ink-muted">
          {{ t('report.zakat_hint') }}
        </p>

        <table class="mt-3 w-full border-collapse text-left text-sm">
          <caption class="sr-only">
            {{ t('report.zakat_title') }} {{ monthLabel(month) }}
          </caption>
          <thead>
            <tr class="border-b border-line-strong">
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('report.zakat_asnaf') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('report.zakat_count') }}</th>
              <th scope="col" class="py-2 text-right font-medium">{{ t('report.amount') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="group in distributionByAsnaf"
              :key="group.asnaf"
              class="border-b border-line"
            >
              <th
                scope="row"
                class="py-2.5 pr-4 font-normal"
              >
                {{ asnafLabel(group.asnaf) }}
              </th>
              <td class="tnum py-2.5 pr-4 text-right">
                {{ group.count }}
              </td>
              <td class="tnum py-2.5 text-right text-clay">
                − {{ amount(group.total) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
/* Cetak A4 (SPEC §4: laporan punya print stylesheet A4). Halaman ini
   adalah satu-satunya tempat yang mengatur cetakan; PDF dibuat dari
   dialog cetak browser, bukan dari server (aturan §3.4.3: ekspor berat
   di klien supaya egress dan CPU gratis tetap cukup). */
@media print {
  @page {
    size: A4;
    margin: 16mm 14mm;
  }

  .report {
    gap: 12px;
    max-width: none;
  }

  /* Navigasi dan tombol tidak ikut tercetak. */
  :global(.km-floating-nav),
  :global(header),
  :global(nav),
  .no-print {
    display: none !important;
  }

  /* Warna teks tetap hitam; latar putih supaya tinta hemat dan kontras
     pasti. Angka tetap tabular. */
  :global(body) {
    background: white;
    color: black;
  }

  table {
    page-break-inside: auto;
  }

  tr {
    page-break-inside: avoid;
  }

  h1, h2 {
    page-break-after: avoid;
  }
}
</style>
