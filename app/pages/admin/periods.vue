<script setup lang="ts">
import { formatIDR } from '~~/shared/money'
definePageMeta({ layout: 'admin' })

// Daftar periode untuk tutup buku dan publikasi. Status dibedakan
// lewat teks dan titik, bukan hanya warna (DESIGN.md §6 butir 5).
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
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="periods"
        :size="28"
        class="text-forest"
      />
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
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      Gagal membaca periode. Coba muat ulang.
    </p>

    <div
      v-else-if="!data || data.periods.length === 0"
      class="km-notice"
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
      class="flex flex-col"
    >
      <li
        v-for="period in data.periods"
        :key="period.id"
        class="flex flex-col gap-3 border-b border-line py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p class="font-serif text-xl">
            {{ monthLabel(period.year_month) }}
          </p>
          <p class="mt-1 flex items-center gap-2 text-sm text-ink-muted">
            <span
              class="km-status"
              :class="period.status === 'published' ? 'km-status-published' : 'km-status-open'"
            >
              <span
                class="km-status-dot"
                aria-hidden="true"
              />
              {{ period.status === 'published' ? 'Terbit' : period.status === 'closed' ? 'Ditutup' : 'Terbuka' }}
            </span>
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
            class="km-btn km-btn-primary"
            @click="act(period.year_month, 'close')"
          >
            Tutup buku
          </button>
          <button
            v-if="period.status === 'closed'"
            type="button"
            :disabled="acting !== ''"
            class="km-btn km-btn-primary"
            @click="act(period.year_month, 'publish')"
          >
            Terbitkan
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
