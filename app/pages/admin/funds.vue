<script setup lang="ts">
definePageMeta({ layout: 'admin' })
// Pengelolaan dana dan kategori. Dana tidak dihapus, hanya dinonaktifkan,
// supaya riwayat transaksi lama tetap utuh (SPEC §5). Semua tambah/ubah
// lewat modal supaya daftar tetap terlihat di belakang.
interface FundRow {
  id: string
  code: string
  name: string
  name_en: string | null
  kind: string
  description: string | null
  is_active: boolean
}

interface CategoryRow {
  id: string
  fund_id: string
  direction: 'income' | 'expense'
  name: string
  is_active: boolean
  system_key: string | null
}

interface AllResponse { funds: FundRow[], categories: CategoryRow[] }

const { data, error, refresh } = await useFetch<AllResponse>('/api/admin/funds/all')

const funds = computed<FundRow[]>(() => data.value?.funds ?? [])
const categories = computed<CategoryRow[]>(() => data.value?.categories ?? [])

// 503 = Supabase belum dikonfigurasi. Tampilkan keadaan kosong, bukan
// "coba muat ulang" untuk masalah penyiapan.
const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

function setFeedback(tone: 'ok' | 'error', message: string) {
  feedbackTone.value = tone
  feedback.value = message
}

type ModalState =
  | { mode: 'closed' }
  | { mode: 'add-fund' }
  | { mode: 'edit-fund', fund: FundRow }
  | { mode: 'add-category' }
  | { mode: 'edit-category', category: CategoryRow }

const modal = ref<ModalState>({ mode: 'closed' })
const saving = ref(false)

const fundForm = reactive({
  code: '',
  name: '',
  kind: 'umum' as 'zakat' | 'wakaf' | 'infaq' | 'umum' | 'pembangunan' | 'lainnya',
  description: ''
})

const editFundForm = reactive({
  name: '',
  description: ''
})

const categoryForm = reactive({
  fundId: '',
  direction: 'income' as 'income' | 'expense',
  name: ''
})

const editCategoryForm = reactive({
  name: ''
})

function openAddFund() {
  fundForm.code = ''
  fundForm.name = ''
  fundForm.kind = 'umum'
  fundForm.description = ''
  modal.value = { mode: 'add-fund' }
}

function openEditFund(fund: FundRow) {
  editFundForm.name = fund.name
  editFundForm.description = fund.description ?? ''
  modal.value = { mode: 'edit-fund', fund }
}

function openAddCategory() {
  categoryForm.fundId = funds.value[0]?.id ?? ''
  categoryForm.direction = 'income'
  categoryForm.name = ''
  modal.value = { mode: 'add-category' }
}

function openEditCategory(category: CategoryRow) {
  editCategoryForm.name = category.name
  modal.value = { mode: 'edit-category', category }
}

async function submitFund() {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/funds', {
      method: 'POST',
      body: {
        code: fundForm.code,
        name: fundForm.name,
        kind: fundForm.kind,
        description: fundForm.description || undefined
      }
    })
    modal.value = { mode: 'closed' }
    setFeedback('ok', `Dana "${fundForm.name}" ditambahkan`)
    await refresh()
  } catch (err) {
    setFeedback('error', err instanceof Error ? err.message : 'Gagal menambah dana')
  } finally {
    saving.value = false
  }
}

async function submitEditFund(fund: FundRow) {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/funds/${fund.id}`, {
      method: 'PATCH',
      body: {
        name: editFundForm.name,
        description: editFundForm.description || null
      }
    })
    modal.value = { mode: 'closed' }
    setFeedback('ok', `Dana "${editFundForm.name}" diubah`)
    await refresh()
  } catch (err) {
    setFeedback('error', err instanceof Error ? err.message : 'Gagal mengubah dana')
  } finally {
    saving.value = false
  }
}

async function submitCategory() {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/categories', {
      method: 'POST',
      body: {
        fundId: categoryForm.fundId,
        direction: categoryForm.direction,
        name: categoryForm.name
      }
    })
    modal.value = { mode: 'closed' }
    setFeedback('ok', `Kategori "${categoryForm.name}" ditambahkan`)
    await refresh()
  } catch (err) {
    setFeedback('error', err instanceof Error ? err.message : 'Gagal menambah kategori')
  } finally {
    saving.value = false
  }
}

async function submitEditCategory(category: CategoryRow) {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/categories/${category.id}`, {
      method: 'PATCH',
      body: { name: editCategoryForm.name }
    })
    modal.value = { mode: 'closed' }
    setFeedback('ok', `Kategori "${editCategoryForm.name}" diubah`)
    await refresh()
  } catch (err) {
    setFeedback('error', err instanceof Error ? err.message : 'Gagal mengubah kategori')
  } finally {
    saving.value = false
  }
}

async function toggleFund(fund: FundRow) {
  feedback.value = ''
  try {
    await $fetch(`/api/admin/funds/${fund.id}`, {
      method: 'PATCH',
      body: { isActive: !fund.is_active }
    })
    setFeedback('ok', fund.is_active
      ? `Dana "${fund.name}" dinonaktifkan. Riwayat tetap tersimpan.`
      : `Dana "${fund.name}" diaktifkan lagi`)
    await refresh()
  } catch (err) {
    setFeedback('error', err instanceof Error ? err.message : 'Gagal mengubah dana')
  }
}

function categoriesOf(fundId: string): CategoryRow[] {
  return categories.value.filter((category) => category.fund_id === fundId)
}

const modalTitle = computed(() => {
  switch (modal.value.mode) {
    case 'add-fund': return 'Tambah dana'
    case 'edit-fund': return `Ubah dana: ${modal.value.fund.name}`
    case 'add-category': return 'Tambah kategori'
    case 'edit-category': return `Ubah kategori: ${modal.value.category.name}`
    default: return ''
  }
})
</script>

<template>
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="funds"
        :size="28"
        class="text-forest"
      />
      Dana dan Kategori
    </h1>

    <p
      v-if="feedback"
      :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
      role="status"
    >
      {{ feedback }}
    </p>

    <div
      v-if="notConfigured"
      class="km-notice"
    >
      <p class="font-medium">
        Dana belum bisa dibaca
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
      Gagal membaca dana. Coba muat ulang.
    </p>

    <template v-else>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="km-btn km-btn-primary"
          @click="openAddFund"
        >
          Tambah dana
        </button>
        <button
          type="button"
          class="km-btn km-btn-secondary"
          @click="openAddCategory"
        >
          Tambah kategori
        </button>
      </div>

      <div class="km-rule pt-5">
        <h2 class="km-eyebrow">
          Daftar dana
        </h2>

        <ul class="mt-2 flex flex-col">
          <li
            v-for="fund in funds"
            :key="fund.id"
            class="border-b border-line py-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-base font-medium">
                  {{ fund.name }}
                  <span
                    v-if="!fund.is_active"
                    class="ml-2 text-xs font-normal text-stone"
                  >nonaktif</span>
                </p>
                <p class="text-sm text-ink-muted">
                  {{ fund.code }} · {{ fund.kind }}
                </p>
                <p
                  v-if="fund.description"
                  class="mt-1 text-sm text-ink-muted"
                >
                  {{ fund.description }}
                </p>
              </div>

              <div class="flex gap-2">
                <button
                  type="button"
                  class="km-btn km-btn-secondary"
                  @click="openEditFund(fund)"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  class="km-btn km-btn-secondary"
                  @click="toggleFund(fund)"
                >
                  {{ fund.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
                </button>
              </div>
            </div>

            <ul
              v-if="categoriesOf(fund.id).length > 0"
              class="mt-3 flex flex-col gap-1"
            >
              <li
                v-for="category in categoriesOf(fund.id)"
                :key="category.id"
                class="flex items-center justify-between gap-2 text-sm"
              >
                <span>
                  {{ category.name }}
                  <span class="text-stone">({{ category.direction === 'income' ? 'masuk' : 'keluar' }})</span>
                  <span
                    v-if="!category.is_active"
                    class="ml-1 text-xs text-stone"
                  >nonaktif</span>
                </span>
                <button
                  v-if="!category.system_key"
                  type="button"
                  class="km-link shrink-0 text-xs"
                  @click="openEditCategory(category)"
                >
                  Ubah
                </button>
              </li>
            </ul>
            <p
              v-else
              class="mt-3 text-sm text-ink-muted"
            >
              Belum ada kategori untuk dana ini.
            </p>
          </li>

          <li
            v-if="funds.length === 0"
            class="py-4"
          >
            <p class="font-medium">
              Belum ada dana
            </p>
            <p class="mt-1 text-sm text-ink-muted">
              Mulai dari tombol "Tambah dana" di atas. Dana pertama membuat kategori "Saldo Awal" otomatis.
            </p>
          </li>
        </ul>
      </div>
    </template>

    <KmModal
      :open="modal.mode !== 'closed'"
      :title="modalTitle"
      @close="modal = { mode: 'closed' }"
    >
      <!-- Tambah dana -->
      <form
        v-if="modal.mode === 'add-fund'"
        class="flex flex-col gap-4"
        @submit.prevent="submitFund"
      >
        <label class="km-field">
          <span class="km-label">Kode</span>
          <input
            v-model="fundForm.code"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="infaq-jumat"
            class="km-input"
          >
          <span class="text-xs text-stone">Huruf kecil, angka, tanda hubung. Dipakai di URL publik.</span>
        </label>

        <label class="km-field">
          <span class="km-label">Nama</span>
          <input
            v-model="fundForm.name"
            required
            maxlength="80"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Jenis</span>
          <select
            v-model="fundForm.kind"
            class="km-input"
          >
            <option value="umum">Umum</option>
            <option value="infaq">Infaq / Sedekah</option>
            <option value="zakat">Zakat</option>
            <option value="wakaf">Wakaf</option>
            <option value="pembangunan">Pembangunan</option>
            <option value="lainnya">Lainnya</option>
          </select>
          <span class="text-xs text-stone">Jenis zakat mengunci pengeluaran ke modul penyaluran.</span>
        </label>

        <label class="km-field">
          <span class="km-label">Peruntukan (opsional)</span>
          <input
            v-model="fundForm.description"
            maxlength="500"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Tambah dana' }}
        </button>
      </form>

      <!-- Ubah dana -->
      <form
        v-else-if="modal.mode === 'edit-fund'"
        class="flex flex-col gap-4"
        @submit.prevent="submitEditFund(modal.fund)"
      >
        <p class="text-sm text-ink-muted">
          Kode <span class="font-mono">{{ modal.fund.code }}</span> dan jenis tidak bisa diubah.
        </p>

        <label class="km-field">
          <span class="km-label">Nama</span>
          <input
            v-model="editFundForm.name"
            required
            maxlength="80"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Peruntukan (opsional)</span>
          <input
            v-model="editFundForm.description"
            maxlength="500"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Simpan perubahan' }}
        </button>
      </form>

      <!-- Tambah kategori -->
      <form
        v-else-if="modal.mode === 'add-category'"
        class="flex flex-col gap-4"
        @submit.prevent="submitCategory"
      >
        <label class="km-field">
          <span class="km-label">Dana</span>
          <select
            v-model="categoryForm.fundId"
            required
            class="km-input"
          >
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
          <span class="km-label">Arah</span>
          <select
            v-model="categoryForm.direction"
            class="km-input"
          >
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Nama</span>
          <input
            v-model="categoryForm.name"
            required
            maxlength="80"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving || !categoryForm.fundId"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Tambah kategori' }}
        </button>
      </form>

      <!-- Ubah kategori -->
      <form
        v-else-if="modal.mode === 'edit-category'"
        class="flex flex-col gap-4"
        @submit.prevent="submitEditCategory(modal.category)"
      >
        <label class="km-field">
          <span class="km-label">Nama</span>
          <input
            v-model="editCategoryForm.name"
            required
            maxlength="80"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Simpan perubahan' }}
        </button>
      </form>
    </KmModal>
  </section>
</template>
