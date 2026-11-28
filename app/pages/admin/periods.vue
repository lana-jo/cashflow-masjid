<script setup lang="ts">
import { formatIDR } from '~~/shared/money'
definePageMeta({ layout: 'admin' })

// Daftar periode untuk tutup buku dan publikasi.
interface PeriodsResponse {
  periods: Array<{
    id: string
    year_month: string
    status: string
    closed_at: string | null
    published_at: string | null
    snapshot: Array<{
      total_income: string
      total_expense: string
      closing_balance: string }>
  }>
}

const { data, error, refresh } = await useFetch<PeriodsResponse>('/api/admin/periods', {
  lazy: true
})

const acting = ref('')
const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

async function act(yearMonth: string, action: 'close' | 'publish') {
  acting.value = `${yearMonth}:${action}`
  feedback.value = ''
  try {
    await $fetch(`/api/admin/periods/${action}`, {
      method: 'POST',
      body: { yearMonth }
    })
    feedbackTone.value = 'ok'
    feedback.value = action === 'close'
      ? `Periode ${yearMonth} ditutup dan snapshot dibuat`
      : `Periode ${yearMonth} diterbitkan`
    await refresh()
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? `Gagal: ${err.message}` : 'Gagal'
  } finally {
    acting.value = ''
  }
}

function monthLabel(ym: string): string {
  const date = new Date(`${ym}-01T00:00:00Z`)
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date)
}

function sumSnapshots(period: PeriodsResponse['periods'][number]): string {
  const total = period.snapshot.reduce((sum, row) => sum + BigInt(row.closing_balance), 0n)
  try {
    return formatIDR(total, 'id')
  } catch {
    return total.toString()
  }
}
</script>

<template>
  <section class="flex flex-col gap-5">
    <h1 class="font-serif text-2xl">
      Periode
    </h1>

    <p
      v-if="feedback"
      :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
      role="status"
    >
      {{ feedback }}
    </p>

    <p
      v-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      Gagal membaca periode. Coba muat ulang.
    </p>

    <div
      v-else-if="!data || data.periods.length === 0"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        Belum ada periode
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        Periode dibuat otomatis saat transaksi pertama pada bulan tersebut dicatat.
      </p>
    </div>

    <ul
      v-else
      class="flex flex-col gap-3"
    >
      <li
        v-for="period in data.periods"
        :key="period.id"
        class="flex flex-col gap-3 rounded-md border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p class="font-medium">
            {{ monthLabel(period.year_month) }}
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Status: {{ period.status }}
            <template v-if="period.snapshot.length > 0">
              · saldo akhir {{ sumSnapshots(period) }}
            </template>
          </p>
        </div>

        <div class="flex gap-2">
          <button
            v-if="period.status === 'open'"
            type="button"
            :disabled="acting !== ''"
            class="min-h-11 rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50"
            @click="act(period.year_month, 'close')"
          >
            Tutup buku
          </button>
          <button
            v-if="period.status === 'closed'"
            type="button"
            :disabled="acting !== ''"
            class="min-h-11 rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50"
            @click="act(period.year_month, 'publish')"
          >
            Terbitkan
          </button>
          <span
            v-if="period.status === 'published'"
            class="inline-flex items-center rounded-sm border border-line px-3 text-sm text-brass"
          >
            Terbit
          </span>
        </div>
      </li>
    </ul>
  </section>
</template>
