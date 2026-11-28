<script setup lang="ts">
// Beranda publik: saldo per dana. Angka dari view publik; bila database
// belum diisi, halaman menampilkan keadaan kosong dengan satu aksi.
import { formatIDR } from '~~/shared/money'

const { data, error } = await useFetch<BalancesResponse>('/api/public/balances')

interface BalancesResponse {
  funds: Array<{
    fund_id: string
    code: string
    name: string
    name_en: string | null
    kind: string
    description: string | null
    balance: string
  }>
}

const { t, locale } = useI18n()

const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})
</script>

<template>
  <section class="flex flex-col gap-6">
    <header class="flex flex-col gap-2">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('home.title') }}
      </h1>
      <p class="text-base text-ink-muted">
        {{ t('home.subtitle') }}
      </p>
    </header>

    <div
      v-if="notConfigured"
      class="rounded-md border border-line bg-surface p-4"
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
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('report.unavailable') }}
    </p>

    <div
      v-else-if="!data || data.funds.length === 0"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('balances.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('balances.empty_hint') }}
      </p>
    </div>

    <ul
      v-else
      class="flex flex-col gap-3 sm:grid sm:grid-cols-2 sm:gap-4"
    >
      <li
        v-for="fund in data.funds"
        :key="fund.fund_id"
      >
        <NuxtLink
          :to="locale === 'en' ? `/en/dana/${fund.code}` : `/dana/${fund.code}`"
          class="block rounded-md border border-line bg-surface p-4 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          <p class="text-sm text-ink-muted">
            {{ locale === 'id' ? fund.name : fund.name_en ?? fund.name }}
          </p>
          <p class="tnum mt-1 font-serif text-2xl">
            {{ formatIDR(BigInt(fund.balance), locale === 'en' ? 'en' : 'id') }}
          </p>
          <p
            v-if="fund.description"
            class="mt-2 text-sm text-ink-muted"
          >
            {{ fund.description }}
          </p>
          <p class="mt-2 text-sm text-forest">
            {{ t('fund.open') }}
          </p>
        </NuxtLink>
      </li>
    </ul>

    <NuxtLink
      :to="locale === 'en' ? '/en/laporan' : '/laporan'"
      class="inline-flex min-h-11 items-center self-start rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
    >
      {{ t('nav.report') }}
    </NuxtLink>
  </section>
</template>
