<script setup lang="ts">
// Informasi donasi: rekening aktif dan kontak DKM. Angka rekening berasal
// dari pengaturan admin, bukan konstanta kode (D9).
interface DonateResponse {
  mosque: {
    name: string
    name_en: string | null
    address: string
    contact_phone: string | null
    contact_email: string | null
    qris_path: string | null
    dkm_chair_name: string | null
  } | null
  bankAccounts: Array<{
    bank_name: string
    account_number: string
    account_holder: string
    label: string | null
  }>
}
const { t, locale } = useI18n()
const { data, error } = await useFetch<DonateResponse>('/api/public/donate')
useHead({ title: () => t('nav.donate') })

// 503 = Supabase belum dikonfigurasi. Tampilkan keadaan kosong, bukan
// ajakan "coba muat ulang" untuk masalah penyiapan.
const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})
// Nomor rekening disalin dengan satu tombol; tidak ada nomor yang
// dikarang, bila belum diisi maka tampil keadaan kosong.
const copied = ref('')
async function copyAccount(accountNumber: string) {
  try {
    await navigator.clipboard.writeText(accountNumber)
    copied.value = accountNumber
    setTimeout(() => {
      if (copied.value === accountNumber) copied.value = ''
    }, 2000)
  } catch {
    copied.value = ''
  }
}
</script>
<template>
  <section class="flex flex-col gap-6">
    <header>
      <h1 class="font-serif text-3xl">
        {{ t('nav.donate') }}
      </h1>
    </header>
    <div
      v-if="notConfigured"
      class="rounded-md border border-line bg-surface p-4"
    >
      <p class="font-medium">
        {{ t('donate.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('donate.empty_hint') }}
      </p>
    </div>

    <p
      v-else-if="error"
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      {{ t('donate.unavailable') }}
    </p>
    <template v-else>
      <div
        v-if="data?.mosque && data.mosque.address"
        class="rounded-md border border-line bg-surface p-4"
      >
        <h2 class="font-medium">
          {{ locale === 'id' ? data.mosque.name : data.mosque.name_en ?? data.mosque.name }}
        </h2>
        <p class="mt-1 text-sm text-ink-muted">
          {{ data.mosque.address }}
        </p>
        <p
          v-if="data.mosque.contact_phone"
          class="mt-1 text-sm text-ink-muted"
        >
          {{ data.mosque.contact_phone }}
        </p>
        <p
          v-if="data.mosque.contact_email"
          class="text-sm text-ink-muted"
        >
          {{ data.mosque.contact_email }}
        </p>
      </div>
      <div
        v-if="data && data.bankAccounts.length === 0"
        class="rounded-md border border-line bg-surface p-4"
      >
        <p class="font-medium">
          {{ t('donate.empty') }}
        </p>
        <p class="mt-1 text-sm text-ink-muted">
          {{ t('donate.empty_hint') }}
        </p>
      </div>
      <ul
        v-else-if="data"
        class="flex flex-col gap-3"
      >
        <li
          v-for="account in data.bankAccounts"
          :key="account.account_number"
          class="flex flex-col gap-2 rounded-md border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p
              v-if="account.label"
              class="text-sm text-ink-muted"
            >
              {{ account.label }}
            </p>
            <p class="tnum text-lg font-medium">
              {{ account.account_number }}
            </p>
            <p class="text-sm text-ink-muted">
              {{ account.bank_name }} · {{ account.account_holder }}
            </p>
          </div>
          <button
            type="button"
            class="min-h-11 self-start rounded-md border border-line-strong px-4 text-base text-forest hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            @click="copyAccount(account.account_number)"
          >
            {{ copied === account.account_number ? t('donate.copied') : t('donate.copy') }}
          </button>
        </li>
      </ul>
      <p
        v-if="data?.mosque?.dkm_chair_name"
        class="text-sm text-ink-muted"
      >
        {{ t('donate.chair', { name: data.mosque.dkm_chair_name }) }}
      </p>
    </template>
  </section>
</template>
