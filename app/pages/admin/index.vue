<script setup lang="ts">
// Dasbor admin: yang perlu perhatian bendahara hari ini.
import { formatIDR } from '~~/shared/money'
definePageMeta({ layout: 'admin' })

interface DashboardResponse {
  balances: Array<{ code: string, name: string, kind: string, balance: string }>
  draftCount: number
  openPeriods: Array<{ year_month: string, status: string }>
  pendingAttachments: number
}

const { data, error } = await useFetch<DashboardResponse>('/api/admin/dashboard')

const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

function amount(value: string): string {
  try {
    return formatIDR(BigInt(value), 'id')
  } catch {
    return value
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
</script>

<template>
  <section class="flex flex-col gap-6">
    <h1 class="font-serif text-2xl">
      Dasbor
    </h1>

    <div
      v-if="notConfigured"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        Ringkasan belum bisa dibaca
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        Database belum terhubung. Selesaikan penyiapan Supabase lebih dulu.
      </p>
    </div>

    <p
      v-else-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      Gagal membaca ringkasan. Coba muat ulang.
    </p>

    <template v-else-if="data">
      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-md border border-line bg-surface p-4">
          <p class="text-sm text-ink-muted">
            Transaksi draft
          </p>
          <p class="tnum mt-1 font-serif text-2xl">
            {{ data.draftCount }}
          </p>
          <p class="mt-1 text-xs text-stone">
            Harus terbit sebelum buku bisa ditutup.
          </p>
        </div>

        <div class="rounded-md border border-line bg-surface p-4">
          <p class="text-sm text-ink-muted">
            Lampiran belum diblur
          </p>
          <p class="tnum mt-1 font-serif text-2xl">
            {{ data.pendingAttachments }}
          </p>
          <p class="mt-1 text-xs text-stone">
            Tidak ikut terbit sampai statusnya diubah.
          </p>
        </div>

        <div class="rounded-md border border-line bg-surface p-4">
          <p class="text-sm text-ink-muted">
            Periode terbuka
          </p>
          <p class="tnum mt-1 font-serif text-2xl">
            {{ data.openPeriods.length }}
          </p>
          <NuxtLink
            to="/admin/periods"
            class="mt-1 inline-block text-sm text-forest hover:underline"
          >
            Buka halaman periode
          </NuxtLink>
        </div>
      </div>

      <div>
        <h2 class="mb-3 text-base font-medium">
          Saldo per dana
        </h2>

        <ul
          v-if="data.balances.length > 0"
          class="flex flex-col gap-2"
        >
          <li
            v-for="balance in data.balances"
            :key="balance.code"
            class="flex items-center justify-between rounded-md border border-line bg-surface p-4"
          >
            <div>
              <p class="font-medium">
                {{ balance.name }}
              </p>
              <p class="text-sm text-ink-muted">
                {{ balance.code }} · {{ balance.kind }}
              </p>
            </div>
            <p class="tnum font-serif text-xl">
              {{ amount(balance.balance) }}
            </p>
          </li>
        </ul>

        <div
          v-else
          class="rounded-md border border-line bg-surface p-4"
        >
          <p class="font-medium">
            Belum ada dana
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Buat dana pertama di halaman Dana, lalu mulai mencatat transaksi.
          </p>
          <NuxtLink
            to="/admin/funds"
            class="mt-3 inline-flex min-h-11 items-center rounded-md bg-forest px-4 text-white hover:bg-forest-strong"
          >
            Buka halaman dana
          </NuxtLink>
        </div>
      </div>

      <div v-if="data.openPeriods.length > 0">
        <h2 class="mb-3 text-base font-medium">
          Periode menunggu ditutup
        </h2>
        <ul class="flex flex-col gap-2">
          <li
            v-for="period in data.openPeriods"
            :key="period.year_month"
            class="rounded-md border border-line bg-surface p-3 text-sm"
          >
            {{ monthLabel(period.year_month) }}
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
