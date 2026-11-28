<script setup lang="ts">
// Grafik garis tren saldo akhir, digambar dengan SVG murni.
// Tanpa pustaka grafik (DESIGN §4.8). Tabel alternatif disediakan untuk
// pembaca layar dan bila SVG tidak ter-render.
import { formatIDR } from '~~/shared/money'

interface HistoryRow {
  year_month: string
  closing_balance: string
}

const props = defineProps<{
  history: HistoryRow[]
  locale: 'id' | 'en'
}>()

const WIDTH = 320
const HEIGHT = 120
const PAD = 8

const points = computed(() => {
  const values = props.history.map((row) => Number(row.closing_balance))
  if (values.length < 2) {
    return []
  }

  // Sumbu Y selalu dari nol. Selisih saldo bisa besar, dan memangkasnya
  // menyesatkan pembaca laporan keuangan; sumbu dari nol juga menghindari
  // label "skala tidak dari nol" yang dibutuhkan DESIGN 3.4 butir 3.
  const max = Math.max(...values, 1)
  const usableHeight = HEIGHT - PAD * 2
  const usableWidth = WIDTH - PAD * 2

  return values.map((value, index) => {
    const x = PAD + (usableWidth * index) / (values.length - 1)
    const y = PAD + usableHeight * (1 - value / max)
    return { x, y, value }
  })
})

const path = computed(() =>
  points.value
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ')
)

function monthLabel(ym: string): string {
  const date = new Date(`${ym}-01T00:00:00Z`)
  return new Intl.DateTimeFormat(props.locale === 'en' ? 'en-US' : 'id-ID', {
    month: 'short',
    timeZone: 'UTC'
  }).format(date)
}

function amount(value: string): string {
  try {
    return formatIDR(BigInt(value), props.locale)
  } catch {
    return value
  }
}

// Maksimum 6 label sumbu X di layar kecil (DESIGN §4.7); sisanya disembunyikan.
const visibleLabels = computed(() => {
  const max = 6
  const total = props.history.length
  if (total <= max) {
    return props.history.map((row, index) => ({ index, label: monthLabel(row.year_month) }))
  }
  const step = Math.ceil(total / max)
  return props.history
    .map((row, index) => ({ index, label: monthLabel(row.year_month) }))
    .filter(({ index }) => index % step === 0 || index === total - 1)
})
</script>

<template>
  <div>
    <svg
      v-if="points.length >= 2"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      class="h-auto w-full"
      role="img"
      :aria-label="`Grafik tren saldo akhir ${history.length} bulan terakhir`"
    >
      <path
        :d="path"
        fill="none"
        stroke="var(--color-forest)"
        stroke-width="2"
        stroke-linejoin="round"
      />
    </svg>

    <div class="mt-2 flex justify-between text-xs text-stone">
      <span
        v-for="item in visibleLabels"
        :key="item.index"
      >
        {{ item.label }}
      </span>
    </div>

    <!-- Alternatif tabel: satu-satunya sumber angka untuk pembaca layar
         dan fallback bila SVG tidak ter-render. -->
    <table class="sr-only">
      <caption>
        Saldo akhir {{ history.length }} bulan terakhir
      </caption>
      <thead>
        <tr>
          <th scope="col">Bulan</th>
          <th scope="col">Saldo akhir</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in history"
          :key="row.year_month"
        >
          <th scope="row">{{ monthLabel(row.year_month) }}</th>
          <td>{{ amount(row.closing_balance) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
