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
    <h1 class="font-serif text-2xl">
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
      class="flex flex-col gap-4 rounded-md border border-line bg-surface p-4"
      @submit.prevent="downloadCsv"
    >
      <h2 class="text-base font-medium">
        Ekspor CSV transaksi
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Dana (opsional)</span>
          <select
            v-model="selectedFund"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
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

        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Pemisah kolom</span>
          <select
            v-model="delimiter"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            <option value=";">
              Titik koma (Excel Indonesia)
            </option>
            <option value=",">
              Koma (standar internasional)
            </option>
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Dari tanggal (opsional)</span>
          <input
            v-model="from"
            type="date"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Sampai tanggal (opsional)</span>
          <input
            v-model="to"
            type="date"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
        </label>
      </div>

      <p class="text-sm text-ink-muted">
        Berkas CSV memuat nama donatur. Simpan di perangkat yang aman, jangan dibagikan ke publik.
      </p>

      <button
        type="submit"
        :disabled="downloading !== ''"
        class="min-h-11 self-start rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      >
        {{ downloading === 'csv' ? 'Menyiapkan...' : 'Unduh CSV' }}
      </button>
    </form>

    <div class="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
      <h2 class="text-base font-medium">
        Ekspor JSON lengkap
      </h2>
      <p class="text-sm text-ink-muted">
        Semua tabel dalam satu berkas, untuk migrasi keluar atau arsip mandiri.
        Ini janji bahwa data tidak terkunci di aplikasi ini.
      </p>
      <button
        type="button"
        :disabled="downloading !== ''"
        class="min-h-11 self-start rounded-md border border-line-strong px-4 text-base text-forest hover:bg-paper disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        @click="downloadJson"
      >
        {{ downloading === 'json' ? 'Menyiapkan...' : 'Unduh JSON' }}
      </button>
    </div>
  </section>
</template>
