<script setup lang="ts">
// Informasi donasi: rekening aktif dan kontak DKM. Angka rekening berasal
// dari pengaturan admin, bukan konstanta kode (D9). Rekening tampil seperti
// dicetak di kertas: serif besar, garis pemisah, tombol salin di kanan.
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
  <section class="flex flex-col gap-8">
    <header class="flex flex-col gap-1">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('nav.donate') }}
      </h1>
    </header>

    <div
      v-if="notConfigured"
      class="km-notice"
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
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('donate.unavailable') }}
    </p>

    <template v-else>
      <div
        v-if="data?.mosque && data.mosque.address"
        class="km-notice"
      >
        <h2 class="font-serif text-xl">
          {{ locale === 'id' ? data.mosque.name : data.mosque.name_en ?? data.mosque.name }}
        </h2>
        <p class="mt-2 max-w-prose text-base text-ink-muted">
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
        class="km-notice"
      >
        <p class="font-medium">
          {{ t('donate.empty') }}
        </p>
        <p class="mt-1 text-sm text-ink-muted">
          {{ t('donate.empty_hint') }}
        </p>
      </div>

      <div
        v-else-if="data"
        class="km-rule pt-5"
      >
        <ul class="flex flex-col">
          <li
            v-for="account in data.bankAccounts"
            :key="account.account_number"
            class="flex flex-col gap-2 border-b border-line py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="min-w-0">
              <p
                v-if="account.label"
                class="km-eyebrow"
              >
                {{ account.label }}
              </p>
              <p class="tnum mt-1 font-serif text-2xl font-semibold">
                {{ account.account_number }}
              </p>
              <p class="mt-0.5 text-sm text-ink-muted">
                {{ account.bank_name }} · {{ account.account_holder }}
              </p>
            </div>
            <button
              type="button"
              class="km-btn km-btn-secondary self-start sm:self-auto"
              @click="copyAccount(account.account_number)"
            >
              {{ copied === account.account_number ? t('donate.copied') : t('donate.copy') }}
            </button>
          </li>
        </ul>
      </div>

      <p
        v-if="data?.mosque?.dkm_chair_name"
        class="text-sm text-ink-muted"
      >
        {{ t('donate.chair', { name: data.mosque.dkm_chair_name }) }}
      </p>
    </template>
  </section>
</template>
