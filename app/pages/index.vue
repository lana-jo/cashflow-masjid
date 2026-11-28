<script setup lang="ts">
// Beranda publik: satu angka utama (saldo total), lalu saldo per dana
// sebagai daftar bergaris, bukan kartu-kartu. Angka dari view publik;
// bila database belum diisi, halaman menampilkan keadaan kosong
// dengan satu aksi.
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
const localePath = useLocalePath()

const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

const funds = computed(() => data.value?.funds ?? [])

function amount(value: string): string {
  try {
    return formatIDR(BigInt(value), locale.value === 'en' ? 'en' : 'id')
  } catch {
    return value
  }
}

const totalBalance = computed(() =>
  funds.value.reduce((sum, fund) => sum + BigInt(fund.balance), 0n)
)
</script>

<template>
  <section class="flex flex-col gap-10">
    <header class="flex flex-col gap-1">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('home.title') }}
      </h1>
      <p class="max-w-prose text-base text-ink-muted">
        {{ t('home.subtitle') }}
      </p>
    </header>

    <div
      v-if="notConfigured"
      class="km-notice"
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
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('report.unavailable') }}
    </p>

    <div
      v-else-if="funds.length === 0"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('balances.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('balances.empty_hint') }}
      </p>
    </div>

    <template v-else>
      <!-- Angka adalah tokoh utama: saldo total, serif besar. -->
      <div>
        <p class="km-eyebrow">
          {{ t('home.balance_label') }}
        </p>
        <p class="tnum mt-1 font-serif text-4xl font-semibold sm:text-5xl">
          {{ amount(totalBalance.toString()) }}
        </p>
      </div>

      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          {{ t('home.per_fund') }}
        </h2>
        <ul class="mt-2">
          <li
            v-for="fund in funds"
            :key="fund.fund_id"
            class="border-b border-line"
          >
            <NuxtLink
              :to="localePath(`/dana/${fund.code}`)"
              class="flex min-h-14 items-baseline justify-between gap-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest"
            >
              <span class="min-w-0">
                <span class="block text-base">{{ locale === 'id' ? fund.name : fund.name_en ?? fund.name }}</span>
                <span
                  v-if="fund.description"
                  class="mt-0.5 block truncate text-sm text-ink-muted"
                >
                  {{ fund.description }}
                </span>
              </span>
              <span class="tnum shrink-0 text-right font-semibold">
                {{ amount(fund.balance) }}
              </span>
            </NuxtLink>
          </li>
        </ul>
      </div>

      <NuxtLink
        :to="localePath('/laporan')"
        class="km-link self-start text-base"
      >
        {{ t('home.see_report') }}
      </NuxtLink>
    </template>
  </section>
</template>
