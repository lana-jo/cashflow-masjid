<script setup lang="ts">
definePageMeta({ layout: 'admin' })
// Pengelolaan dana dan kategori. Dana tidak dihapus, hanya dinonaktifkan,
// supaya riwayat transaksi lama tetap utuh (SPEC §5).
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

const newFund = reactive({
  code: '',
  name: '',
  kind: 'umum' as 'zakat' | 'wakaf' | 'infaq' | 'umum' | 'pembangunan' | 'lainnya',
  description: ''
})

const newCategory = reactive({
  fundId: '',
  direction: 'income' as 'income' | 'expense',
  name: ''
})

const savingFund = ref(false)
const savingCategory = ref(false)

watch(funds, (list) => {
  if (!newCategory.fundId && list.length > 0) {
    newCategory.fundId = list[0]!.id
  }
}, { immediate: true })

async function addFund() {
  savingFund.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/funds', {
      method: 'POST',
      body: {
        code: newFund.code,
        name: newFund.name,
        kind: newFund.kind,
        description: newFund.description || undefined
      }
    })
    feedbackTone.value = 'ok'
    feedback.value = `Dana "${newFund.name}" ditambahkan`
    newFund.code = ''
    newFund.name = ''
    newFund.description = ''
    await refresh()
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Gagal menambah dana'
  } finally {
    savingFund.value = false
  }
}

async function addCategory() {
  savingCategory.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/categories', {
      method: 'POST',
      body: {
        fundId: newCategory.fundId,
        direction: newCategory.direction,
        name: newCategory.name
      }
    })
    feedbackTone.value = 'ok'
    feedback.value = `Kategori "${newCategory.name}" ditambahkan`
    newCategory.name = ''
    await refresh()
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Gagal menambah kategori'
  } finally {
    savingCategory.value = false
  }
}

async function toggleFund(fund: FundRow) {
  feedback.value = ''
  try {
    await $fetch(`/api/admin/funds/${fund.id}`, {
      method: 'PATCH',
      body: { isActive: !fund.is_active }
    })
    feedbackTone.value = 'ok'
    feedback.value = fund.is_active
      ? `Dana "${fund.name}" dinonaktifkan. Riwayat tetap tersimpan.`
      : `Dana "${fund.name}" diaktifkan lagi`
    await refresh()
  } catch (err) {
    feedbackTone.value = 'error'
    feedback.value = err instanceof Error ? err.message : 'Gagal mengubah dana'
  }
}

function categoriesOf(fundId: string): CategoryRow[] {
  return categories.value.filter((category) => category.fund_id === fundId)
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <h1 class="font-serif text-2xl">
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
      class="rounded-md border border-line bg-surface p-4"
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
      class="rounded-md border border-clay bg-surface p-4 text-sm text-clay"
      role="alert"
    >
      Gagal membaca dana. Coba muat ulang.
    </p>

    <template v-else>
      <form
        class="flex flex-col gap-4 rounded-md border border-line bg-surface p-4"
        @submit.prevent="addFund"
      >
        <h2 class="text-base font-medium">
          Tambah dana
        </h2>

        <div class="grid gap-4 sm:grid-cols-2">
          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Kode</span>
            <input
              v-model="newFund.code"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              placeholder="infaq-jumat"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
            <span class="text-xs text-stone">Huruf kecil, angka, tanda hubung. Dipakai di URL publik.</span>
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Nama</span>
            <input
              v-model="newFund.name"
              required
              maxlength="80"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Jenis</span>
            <select
              v-model="newFund.kind"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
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

          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Peruntukan (opsional)</span>
            <input
              v-model="newFund.description"
              maxlength="500"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
          </label>
        </div>

        <button
          type="submit"
          :disabled="savingFund"
          class="min-h-11 self-start rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          {{ savingFund ? 'Menyimpan...' : 'Tambah dana' }}
        </button>
      </form>

      <form
        class="flex flex-col gap-4 rounded-md border border-line bg-surface p-4"
        @submit.prevent="addCategory"
      >
        <h2 class="text-base font-medium">
          Tambah kategori
        </h2>

        <div class="grid gap-4 sm:grid-cols-3">
          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Dana</span>
            <select
              v-model="newCategory.fundId"
              required
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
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

          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Arah</span>
            <select
              v-model="newCategory.direction"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
              <option value="income">Pemasukan</option>
              <option value="expense">Pengeluaran</option>
            </select>
          </label>

          <label class="flex flex-col gap-1">
            <span class="text-sm text-ink-muted">Nama</span>
            <input
              v-model="newCategory.name"
              required
              maxlength="80"
              class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            >
          </label>
        </div>

        <button
          type="submit"
          :disabled="savingCategory || !newCategory.fundId"
          class="min-h-11 self-start rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          {{ savingCategory ? 'Menyimpan...' : 'Tambah kategori' }}
        </button>
      </form>

      <div>
        <h2 class="mb-3 text-base font-medium">
          Daftar dana
        </h2>

        <ul class="flex flex-col gap-3">
          <li
            v-for="fund in funds"
            :key="fund.id"
            class="rounded-md border border-line bg-surface p-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p class="font-medium">
                  {{ fund.name }}
                  <span
                    v-if="!fund.is_active"
                    class="ml-2 rounded-sm border border-line px-2 text-xs text-stone"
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

              <button
                type="button"
                class="min-h-11 rounded-md border border-line-strong px-4 text-base text-forest hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
                @click="toggleFund(fund)"
              >
                {{ fund.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
              </button>
            </div>

            <ul
              v-if="categoriesOf(fund.id).length > 0"
              class="mt-3 flex flex-wrap gap-2"
            >
              <li
                v-for="category in categoriesOf(fund.id)"
                :key="category.id"
                class="rounded-sm border border-line px-2 py-1 text-xs"
              >
                {{ category.name }}
                <span class="text-stone">({{ category.direction === 'income' ? 'masuk' : 'keluar' }})</span>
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
            class="rounded-md border border-line bg-surface p-4"
          >
            <p class="font-medium">
              Belum ada dana
            </p>
            <p class="mt-1 text-sm text-ink-muted">
              Mulai dari form di atas. Dana pertama membuat kategori "Saldo Awal" otomatis.
            </p>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
