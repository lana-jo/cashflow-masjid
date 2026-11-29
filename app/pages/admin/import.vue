<script setup lang="ts">
// Impor transaksi: unggah CSV atau tempel URL Google Sheets, pratinjau,
// lalu commit. Dua langkah (commit=false lalu commit=true) supaya admin
// melihat baris bermasalah sebelum menyimpan apa pun.
import type { ColumnRole } from '~~/shared/import-mapping'
definePageMeta({ layout: 'admin' })

interface InvalidRow { rowNumber: number, errors: string[] }

interface ImportResponse {
  committed: boolean
  rowCount: number
  validCount: number
  invalidCount: number
  duplicateCount: number
  invalid: InvalidRow[]
  header: string[]
  mapping: Array<ColumnRole | null>
  imported?: number
  batchId?: string
  hint?: string
}

const source = ref<'csv' | 'gsheet'>('csv')
const url = ref('')
const csvText = ref('')
const fileName = ref('')

const preview = ref<ImportResponse | null>(null)
const result = ref<ImportResponse | null>(null)
const busy = ref('')
const errorMessage = ref('')

const roleLabels = computed<Record<ColumnRole, string>>(() => ({
  occurred_on: 'Tanggal',
  amount: 'Nominal',
  direction: 'Jenis (masuk/keluar)',
  fund: 'Dana',
  category: 'Kategori',
  description: 'Keterangan',
  method: 'Metode',
  reference_no: 'No. referensi',
  donor_name: 'Donatur'
}))

async function onFileChosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  errorMessage.value = ''

  if (file.size > 5 * 1024 * 1024) {
    errorMessage.value = 'Berkas lebih dari 5 MB. Pecah menjadi beberapa berkas.'
    input.value = ''
    return
  }
  fileName.value = file.name
  csvText.value = await file.text()
  input.value = ''
}

async function run(commit: boolean) {
  busy.value = commit ? 'commit' : 'preview'
  errorMessage.value = ''
  if (commit) result.value = null
  else preview.value = null

  try {
    const response = await $fetch<ImportResponse>('/api/admin/import', {
      method: 'POST',
      body: {
        source: source.value,
        ...(source.value === 'gsheet' ? { url: url.value } : { content: csvText.value, fileName: fileName.value }),
        mapping: preview.value?.mapping,
        commit
      }
    })

    if (commit) {
      result.value = response
      preview.value = response
    } else {
      preview.value = response
    }
  } catch (error) {
    const message = error instanceof Error && 'data' in error
      ? String((error.data as { statusMessage?: string })?.statusMessage ?? error.message)
      : error instanceof Error ? error.message : 'Impor gagal'
    errorMessage.value = message
  } finally {
    busy.value = ''
  }
}

const canPreview = computed(() =>
  source.value === 'gsheet' ? url.value.trim().length > 0 : csvText.value.length > 0
)
</script>

<template>
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="ledger"
        :size="28"
        class="text-forest"
      />
      Impor
    </h1>

    <p
      v-if="errorMessage"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ errorMessage }}
    </p>

    <form
      class="flex flex-col gap-4"
      @submit.prevent="run(false)"
    >
      <div class="flex flex-wrap gap-2">
        <label class="flex items-center gap-2">
          <input
            v-model="source"
            type="radio"
            value="csv"
            name="source"
          >
          <span>Berkas CSV</span>
        </label>
        <label class="flex items-center gap-2">
          <input
            v-model="source"
            type="radio"
            value="gsheet"
            name="source"
          >
          <span>Google Sheets</span>
        </label>
      </div>

      <label
        v-if="source === 'csv'"
        class="km-field"
      >
        <span class="km-label">Berkas CSV (maksimum 5 MB)</span>
        <input
          type="file"
          accept="text/csv,.csv"
          class="km-input"
          @change="onFileChosen"
        >
        <span
          v-if="fileName"
          class="text-xs text-stone"
        >{{ fileName }} · {{ csvText.length.toLocaleString('id-ID') }} karakter</span>
      </label>

      <label
        v-else
        class="km-field"
      >
        <span class="km-label">URL Google Sheets</span>
        <input
          v-model="url"
          type="url"
          placeholder="https://docs.google.com/spreadsheets/d/..."
          class="km-input"
        >
        <span class="text-xs text-stone">
          Bagikan spreadsheet dengan "siapa pun yang memiliki tautan". Hanya
          docs.google.com yang diterima.
        </span>
      </label>

      <button
        type="submit"
        :disabled="busy !== '' || !canPreview"
        class="km-btn km-btn-primary self-start"
      >
        {{ busy === 'preview' ? 'Membaca...' : 'Pratinjau' }}
      </button>
    </form>

    <template v-if="preview">
      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          Pemetaan kolom
        </h2>
        <ul class="mt-2 flex flex-col text-sm">
          <li
            v-for="(name, index) in preview.header"
            :key="index"
            class="flex justify-between gap-3 border-b border-line py-2"
          >
            <span>{{ name }}</span>
            <span class="text-ink-muted">
              {{ preview.mapping[index] ? roleLabels[preview.mapping[index]!] : 'diabaikan' }}
            </span>
          </li>
        </ul>
      </div>

      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          Ringkasan
        </h2>
        <dl class="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-ink-muted">Baris dibaca</dt>
            <dd class="tnum text-lg font-semibold">{{ preview.rowCount }}</dd>
          </div>
          <div>
            <dt class="text-ink-muted">Siap disimpan</dt>
            <dd class="tnum text-lg font-semibold text-forest">{{ preview.validCount }}</dd>
          </div>
          <div>
            <dt class="text-ink-muted">Bermasalah</dt>
            <dd class="tnum text-lg font-semibold text-clay">{{ preview.invalidCount }}</dd>
          </div>
          <div>
            <dt class="text-ink-muted">Duplikat</dt>
            <dd class="tnum text-lg font-semibold">{{ preview.duplicateCount }}</dd>
          </div>
        </dl>
      </div>

      <div
        v-if="preview.invalid.length > 0"
        class="km-rule pt-5"
      >
        <h2 class="km-eyebrow">
          Baris bermasalah
        </h2>
        <p class="mt-1 text-sm text-ink-muted">
          Baris ini tidak akan disimpan. Perbaiki berkasnya, atau buat dana/kategori
          yang kurang lebih dulu. Impor tidak membuat dana atau kategori otomatis.
        </p>
        <ul class="mt-2 flex flex-col text-sm">
          <li
            v-for="row in preview.invalid"
            :key="row.rowNumber"
            class="border-b border-line py-2"
          >
            <p class="font-medium">
              Baris {{ row.rowNumber }}
            </p>
            <p class="text-clay">
              {{ row.errors.join('; ') }}
            </p>
          </li>
        </ul>
      </div>

      <p
        v-if="result?.committed"
        class="km-notice text-sm"
      >
        <span class="font-medium">{{ result.imported }} baris disimpan.</span>
        {{ result.hint }}
      </p>

      <div
        v-else
        class="flex flex-wrap gap-2"
      >
        <button
          type="button"
          :disabled="busy !== '' || preview.validCount === 0"
          class="km-btn km-btn-primary"
          @click="run(true)"
        >
          {{ busy === 'commit' ? 'Menyimpan...' : `Simpan ${preview.validCount} baris` }}
        </button>
        <NuxtLink
          to="/admin/transactions"
          class="km-btn km-btn-secondary"
        >
          Batal
        </NuxtLink>
      </div>
    </template>
  </section>
</template>
