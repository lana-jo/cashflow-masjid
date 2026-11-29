<script setup lang="ts">
// Halaman ekspor. Berkas dibangun di server, bukan di browser, karena
// ekspor penuh membaca seluruh tabel dan ekspor CSV memuat donor_name
// yang hanya boleh keluar untuk admin.
definePageMeta({ layout: 'admin' })

interface FundsResponse {
  funds: Array<{ id: string, code: string, name: string }>
}

const { data: fundsData } = await useFetch<FundsResponse>('/api/admin/funds/all')

const funds = computed(() => fundsData.value?.funds ?? [])

const selectedFund = ref('')
const from = ref('')
const to = ref('')
const delimiter = ref<';' | ','>(';')

const downloading = ref('')
const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

function buildQuery(): string {
  const params = new URLSearchParams()
  if (selectedFund.value) params.set('fundId', selectedFund.value)
  if (from.value) params.set('from', from.value)
  if (to.value) params.set('to', to.value)
  params.set('delimiter', delimiter.value)
  return params.toString()
}

async function downloadCsv() {
  downloading.value = 'csv'
  feedback.value = ''
  try {
    const response = await fetch(`/api/admin/export/csv?${buildQuery()}`)
    if (!response.ok) {
      throw new Error(`Server menolak ekspor (${response.status})`)
    }

    const blob = await response.blob()
    const filename = parseFilename(response.headers.get('Content-Disposition')) ?? 'transaksi.csv'
    saveBlob(blob, filename)

    feedbackTone.value = 'ok'
    feedback.value = 'Berkas CSV diunduh'
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Ekspor gagal'
  } finally {
    downloading.value = ''
  }
}

async function downloadXlsx() {
  downloading.value = 'xlsx'
  feedback.value = ''
  try {
    const params = new URLSearchParams()
    if (from.value) params.set('from', from.value)
    if (to.value) params.set('to', to.value)
    const response = await fetch(`/api/admin/export/xlsx?${params.toString()}`)
    if (!response.ok) {
      throw new Error(`Server menolak ekspor (${response.status})`)
    }

    const blob = await response.blob()
    const filename = parseFilename(response.headers.get('Content-Disposition')) ?? 'keuangan-masjid.xlsx'
    saveBlob(blob, filename)

    feedbackTone.value = 'ok'
    feedback.value = 'Berkas XLSX diunduh: sheet Ringkasan dan Transaksi'
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Ekspor gagal'
  } finally {
    downloading.value = ''
  }
}

async function downloadJson() {
  downloading.value = 'json'
  feedback.value = ''
  try {
    const response = await fetch('/api/admin/export/json')
    if (!response.ok) {
      throw new Error(`Server menolak ekspor (${response.status})`)
    }

    const blob = await response.blob()
    const filename = parseFilename(response.headers.get('Content-Disposition')) ?? 'keuangan-masjid.json'
    saveBlob(blob, filename)

    feedbackTone.value = 'ok'
    feedback.value = 'Berkas JSON lengkap diunduh'
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Ekspor gagal'
  } finally {
    downloading.value = ''
  }
}

function parseFilename(header: string | null): string | null {
  if (!header) return null
  const match = header.match(/filename="([^"]+)"/)
  return match?.[1] ?? null
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="export"
        :size="28"
        class="text-forest"
      />
      Ekspor
    </h1>

    <p
      v-if="feedback"
      :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
      role="status"
    >
      {{ feedback }}
    </p>

    <form
      class="flex flex-col gap-4"
      @submit.prevent="downloadCsv"
    >
      <h2 class="km-eyebrow">
        Ekspor CSV transaksi
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="km-field">
          <span class="km-label">Dana (opsional)</span>
          <select
            v-model="selectedFund"
            class="km-input"
          >
            <option value="">
              Semua dana
            </option>
            <option
              v-for="fund in funds"
              :key="fund.id"
              :value="fund.id"
            >
              {{ fund.name }}
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Pemisah kolom</span>
          <select
            v-model="delimiter"
            class="km-input"
          >
            <option value=";">
              Titik koma (Excel Indonesia)
            </option>
            <option value=",">
              Koma (standar internasional)
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Dari tanggal (opsional)</span>
          <input
            v-model="from"
            type="date"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Sampai tanggal (opsional)</span>
          <input
            v-model="to"
            type="date"
            class="km-input"
          >
        </label>
      </div>

      <p class="text-sm text-ink-muted">
        Berkas CSV memuat nama donatur. Simpan di perangkat yang aman, jangan dibagikan ke publik.
      </p>

      <button
        type="submit"
        :disabled="downloading !== ''"
        class="km-btn km-btn-primary self-start"
      >
        {{ downloading === 'csv' ? 'Menyiapkan...' : 'Unduh CSV' }}
      </button>
    </form>

    <div class="flex flex-col gap-3">
      <h2 class="km-eyebrow">
        Ekspor XLSX
      </h2>
      <p class="text-sm text-ink-muted">
        Dua sheet: Ringkasan (saldo per dana) dan Transaksi. Nominal
        tersimpan sebagai angka sehingga bisa langsung dijumlahkan di Excel.
        Rentang tanggal memakai isian di form CSV di atas.
      </p>
      <button
        type="button"
        :disabled="downloading !== ''"
        class="km-btn km-btn-secondary self-start"
        @click="downloadXlsx"
      >
        {{ downloading === 'xlsx' ? 'Menyiapkan...' : 'Unduh XLSX' }}
      </button>
    </div>

    <div class="flex flex-col gap-3">
      <h2 class="km-eyebrow">
        Ekspor JSON lengkap
      </h2>
      <p class="text-sm text-ink-muted">
        Semua tabel dalam satu berkas, untuk migrasi keluar atau arsip mandiri.
        Ini janji bahwa data tidak terkunci di aplikasi ini.
      </p>
      <button
        type="button"
        :disabled="downloading !== ''"
        class="km-btn km-btn-secondary self-start"
        @click="downloadJson"
      >
        {{ downloading === 'json' ? 'Menyiapkan...' : 'Unduh JSON' }}
      </button>
    </div>
  </section>
</template>
