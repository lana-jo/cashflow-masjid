<script setup lang="ts">
definePageMeta({ layout: 'admin' })
// Pengaturan identitas masjid. Semua nilai di sini adalah data yang diisi
// pengguna, bukan konstanta kode (D9), sehingga aplikasi bisa hidup
// sebelum data lengkap.
interface SettingsResponse {
  settings: {
    name: string
    name_en: string | null
    address: string
    contact_phone: string | null
    contact_email: string | null
    dkm_chair_name: string | null
    locale_default: string
    signature_enabled: boolean
    ledger_start_on: string | null
  } | null
  bankAccounts: Array<{
    id: string
    bank_name: string
    account_number: string
    account_holder: string
    label: string | null
    is_active: boolean
  }>
}

const { data, error } = await useFetch<SettingsResponse>('/api/admin/settings')

const form = reactive({
  name: '',
  nameEn: '',
  address: '',
  contactPhone: '',
  contactEmail: '',
  dkmChairName: '',
  localeDefault: 'id' as 'id' | 'en',
  signatureEnabled: false,
  ledgerStartOn: ''
})

watch(data, (value) => {
  const settings = value?.settings
  if (!settings) return
  form.name = settings.name
  form.nameEn = settings.name_en ?? ''
  form.address = settings.address
  form.contactPhone = settings.contact_phone ?? ''
  form.contactEmail = settings.contact_email ?? ''
  form.dkmChairName = settings.dkm_chair_name ?? ''
  form.localeDefault = settings.locale_default === 'en' ? 'en' : 'id'
  form.signatureEnabled = settings.signature_enabled
  form.ledgerStartOn = settings.ledger_start_on ?? ''
}, { immediate: true })

const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

const saving = ref(false)
const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

async function save() {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/settings', {
      method: 'PATCH',
      body: {
        name: form.name,
        nameEn: form.nameEn || null,
        address: form.address,
        contactPhone: form.contactPhone || null,
        contactEmail: form.contactEmail || null,
        dkmChairName: form.dkmChairName || null,
        localeDefault: form.localeDefault,
        signatureEnabled: form.signatureEnabled,
        ledgerStartOn: form.ledgerStartOn || null
      }
    })
    feedbackTone.value = 'ok'
    feedback.value = 'Pengaturan tersimpan'
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="settings"
        :size="28"
        class="text-forest"
      />
      Pengaturan
    </h1>

    <div
      v-if="notConfigured"
      class="km-notice"
    >
      <p class="font-medium">
        Pengaturan belum bisa dibaca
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
      Gagal membaca pengaturan. Coba muat ulang.
    </p>

    <form
      v-else
      class="flex flex-col gap-4"
      @submit.prevent="save"
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="km-field">
          <span class="km-label">Nama masjid</span>
          <input
            v-model="form.name"
            maxlength="120"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Nama masjid (English, opsional)</span>
          <input
            v-model="form.nameEn"
            maxlength="120"
            class="km-input"
          >
        </label>

        <label class="flex flex-col gap-1 sm:col-span-2">
          <span class="km-label">Alamat</span>
          <input
            v-model="form.address"
            maxlength="300"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Telepon (opsional)</span>
          <input
            v-model="form.contactPhone"
            type="tel"
            maxlength="40"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Email (opsional)</span>
          <input
            v-model="form.contactEmail"
            type="email"
            maxlength="120"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Nama ketua DKM</span>
          <input
            v-model="form.dkmChairName"
            maxlength="120"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Tanggal mulai pencatatan</span>
          <input
            v-model="form.ledgerStartOn"
            type="date"
            class="km-input"
          >
          <span class="text-xs text-stone">Transaksi sebelum tanggal ini tidak dihitung.</span>
        </label>

        <label class="km-field">
          <span class="km-label">Bahasa bawaan</span>
          <select
            v-model="form.localeDefault"
            class="km-input"
          >
            <option value="id">Indonesia</option>
            <option value="en">English</option>
          </select>
        </label>

        <label class="flex items-start gap-2 sm:col-span-2">
          <input
            v-model="form.signatureEnabled"
            type="checkbox"
            class="mt-1 h-5 w-5"
          >
          <span class="text-sm">
            Aktifkan tanda tangan periode
            <span class="block text-xs text-stone">
              Laporan terbit menyimpan hash snapshot sehingga perubahan bisa dideteksi.
            </span>
          </span>
        </label>
      </div>

      <p
        v-if="feedback"
        :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
        role="status"
      >
        {{ feedback }}
      </p>

      <button
        type="submit"
        :disabled="saving"
        class="km-btn km-btn-primary self-start"
      >
        {{ saving ? 'Menyimpan...' : 'Simpan pengaturan' }}
      </button>
    </form>

    <div
      v-if="data && data.bankAccounts.length > 0"
      class="km-rule pt-5"
    >
      <h2 class="km-eyebrow">
        Rekening donasi
      </h2>
      <ul class="mt-2 flex flex-col gap-2">
        <li
          v-for="account in data.bankAccounts"
          :key="account.id"
          class="text-sm"
        >
          <span class="tnum">{{ account.account_number }}</span>
          · {{ account.bank_name }} · {{ account.account_holder }}
        </li>
      </ul>
    </div>
  </section>
</template>
