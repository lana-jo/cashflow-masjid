<script setup lang="ts">
// Dasbor admin: yang perlu perhatian bendahara hari ini. Angka perhatian
// (draft, lampiran) tampil sebagai angka besar, bukan kartu kecil berjejer.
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
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="home"
        :size="28"
        class="text-forest"
      />
      Dasbor
    </h1>

    <div
      v-if="notConfigured"
      class="km-notice"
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
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      Gagal membaca ringkasan. Coba muat ulang.
    </p>

    <template v-else-if="data">
      <!-- Yang butuh perhatian: angka besar, bukan kartu kecil. -->
      <div class="grid gap-6 sm:grid-cols-3">
        <div>
          <p class="tnum font-serif text-4xl font-semibold">
            {{ data.draftCount }}
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Transaksi draft
          </p>
          <p class="mt-0.5 text-xs text-stone">
            Harus terbit sebelum buku bisa ditutup.
          </p>
        </div>

        <div>
          <p class="tnum font-serif text-4xl font-semibold">
            {{ data.pendingAttachments }}
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Lampiran belum diblur
          </p>
          <p class="mt-0.5 text-xs text-stone">
            Tidak ikut terbit sampai statusnya diubah.
          </p>
        </div>

        <div>
          <p class="tnum font-serif text-4xl font-semibold">
            {{ data.openPeriods.length }}
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Periode terbuka
          </p>
          <NuxtLink
            to="/admin/periods"
            class="km-link mt-1 inline-block text-sm"
          >
            Buka halaman periode
          </NuxtLink>
        </div>
      </div>

      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          Saldo per dana
        </h2>

        <ul
          v-if="data.balances.length > 0"
          class="mt-2 flex flex-col"
        >
          <li
            v-for="balance in data.balances"
            :key="balance.code"
            class="flex items-baseline justify-between gap-4 border-b border-line py-3"
          >
            <span class="min-w-0">
              <span class="block text-base">{{ balance.name }}</span>
              <span class="block text-sm text-ink-muted">{{ balance.code }} · {{ balance.kind }}</span>
            </span>
            <span class="tnum shrink-0 font-serif text-xl font-semibold">
              {{ amount(balance.balance) }}
            </span>
          </li>
        </ul>

        <div
          v-else
          class="mt-2"
        >
          <p class="font-medium">
            Belum ada dana
          </p>
          <p class="mt-1 text-sm text-ink-muted">
            Buat dana pertama di halaman Dana, lalu mulai mencatat transaksi.
          </p>
          <NuxtLink
            to="/admin/funds"
            class="km-btn km-btn-primary mt-3"
          >
            Buka halaman dana
          </NuxtLink>
        </div>
      </div>

      <div
        v-if="data.openPeriods.length > 0"
        class="km-rule pt-5"
      >
        <h2 class="km-eyebrow">
          Periode menunggu ditutup
        </h2>
        <ul class="mt-2 flex flex-col">
          <li
            v-for="period in data.openPeriods"
            :key="period.year_month"
            class="border-b border-line py-3 text-base"
          >
            {{ monthLabel(period.year_month) }}
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
