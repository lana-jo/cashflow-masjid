<script setup lang="ts">
// Halaman transaksi admin: daftar dan form input cepat.
// Bendahara sering memasukkan 20 transaksi sekali duduk (SPEC §5.1), jadi
// tombol "Simpan dan tambah lagi" mempertahankan pilihan dana dan kategori.
import { formatIDR } from '~~/shared/money'
definePageMeta({ layout: 'admin' })

interface FundRow { id: string, code: string, name: string, kind: string }
interface CategoryRow { id: string, fund_id: string, direction: 'income' | 'expense', name: string }
interface TransactionRow {
  id: string
  type: string
  amount: string
  occurred_on: string
  description: string
  status: string
  fund: { code: string, name: string } | null
  category: { name: string } | null
}

interface CatalogResponse { funds: FundRow[], categories: CategoryRow[] }

const { data: catalog } = await useFetch<CatalogResponse>('/api/admin/funds')

const funds = computed(() => catalog.value?.funds ?? [])
const categories = computed(() => catalog.value?.categories ?? [])

const form = reactive({
  type: 'income' as 'income' | 'expense' | 'opening',
  fundId: '',
  categoryId: '',
  amount: '',
  occurredOn: new Date().toISOString().slice(0, 10),
  description: '',
  status: 'draft' as 'draft' | 'published'
})

const saving = ref(false)
const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

const categoriesForForm = computed(() =>
  categories.value.filter((category) => {
    if (category.fund_id !== form.fundId) return false
    return category.direction === (form.type === 'expense' ? 'expense' : 'income')
  })
)

watch([() => form.fundId, () => form.type], () => {
  if (!categoriesForForm.value.some((category) => category.id === form.categoryId)) {
    form.categoryId = categoriesForForm.value[0]?.id ?? ''
  }
})

// Dana terakhir dipakai disimpan, sesuai alur input cepat di SPEC §5.1.
watch(() => form.fundId, (value) => {
  if (value) localStorage.setItem('km:lastFundId', value)
})
watch(() => form.categoryId, (value) => {
  if (value) localStorage.setItem('km:lastCategoryId', value)
})

onMounted(() => {
  const lastFund = localStorage.getItem('km:lastFundId')
  if (lastFund && funds.value.some((fund) => fund.id === lastFund)) {
    form.fundId = lastFund
  } else {
    form.fundId = funds.value[0]?.id ?? ''
  }
  const lastCategory = localStorage.getItem('km:lastCategoryId')
  if (lastCategory && categories.value.some((category) => category.id === lastCategory)) {
    form.categoryId = lastCategory
  }
})

async function save(again: boolean) {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/transactions', {
      method: 'POST',
      body: {
        fundId: form.fundId,
        categoryId: form.categoryId,
        type: form.type,
        amount: form.amount,
        occurredOn: form.occurredOn,
        description: form.description,
        status: form.status
      }
    })

    feedbackTone.value = 'ok'
    feedback.value = 'Transaksi tersimpan'
    form.amount = ''
    form.description = ''
    if (!again) {
      await refresh()
    }
  } catch (error) {
    feedbackTone.value = 'error'
    const message = error instanceof Error ? error.message : 'Gagal menyimpan'
    feedback.value = `Gagal menyimpan: ${message}`
  } finally {
    saving.value = false
  }
}

interface ListResponse { transactions: TransactionRow[] }

const { data: list, refresh } = await useFetch<ListResponse>('/api/admin/transactions', {
  query: { limit: 50 },
  lazy: true
})

const rows = computed(() => list.value?.transactions ?? [])

function displayAmount(row: TransactionRow): string {
  try {
    return formatIDR(BigInt(row.amount), 'id')
  } catch {
    return row.amount
  }
}

const typeLabel: Record<string, string> = {
  income: 'Masuk',
  expense: 'Keluar',
  opening: 'Saldo awal',
  transfer_in: 'Transfer masuk',
  transfer_out: 'Transfer keluar'
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <h1 class="font-serif text-2xl">
      Transaksi
    </h1>

    <form
      class="flex flex-col gap-4 rounded-md border border-line bg-surface p-4 sm:p-5"
      @submit.prevent="save(false)"
    >
      <h2 class="text-base font-medium">
        Tambah transaksi
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Jenis</span>
          <select
            v-model="form.type"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            <option value="income">
              Pemasukan
            </option>
            <option value="expense">
              Pengeluaran
            </option>
            <option value="opening">
              Saldo awal
            </option>
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Dana</span>
          <select
            v-model="form.fundId"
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
          <span class="text-sm text-ink-muted">Kategori</span>
          <select
            v-model="form.categoryId"
            required
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
            <option
              v-for="category in categoriesForForm"
              :key="category.id"
              :value="category.id"
            >
              {{ category.name }}
            </option>
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm text-ink-muted">Tanggal</span>
          <input
            v-model="form.occurredOn"
            type="date"
            required
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
        </label>

        <label class="flex flex-col gap-1 sm:col-span-2">
          <span class="text-sm text-ink-muted">Nominal</span>
          <input
            v-model="form.amount"
            inputmode="numeric"
            placeholder="50000, 50.000, atau 50rb"
            required
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
        </label>

        <label class="flex flex-col gap-1 sm:col-span-2">
          <span class="text-sm text-ink-muted">
            Keterangan{{ form.type === 'expense' || form.type === 'opening' ? ' (wajib)' : '' }}
          </span>
          <input
            v-model="form.description"
            type="text"
            maxlength="500"
            class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          >
        </label>
      </div>

      <p
        v-if="feedback"
        :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
        role="status"
      >
        {{ feedback }}
      </p>

      <div class="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          :disabled="saving || !form.fundId || !form.categoryId"
          class="min-h-11 rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          {{ saving ? 'Menyimpan...' : 'Simpan transaksi' }}
        </button>
        <button
          type="button"
          :disabled="saving || !form.fundId || !form.categoryId"
          class="min-h-11 rounded-md border border-line-strong px-4 text-base text-forest hover:bg-paper disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          @click="save(true)"
        >
          Simpan dan tambah lagi
        </button>
      </div>
    </form>

    <div>
      <h2 class="mb-3 text-base font-medium">
        50 transaksi terakhir
      </h2>

      <!-- Daftar berlabel di bawah 640px; tabel penuh di atasnya (AGENTS 3.5). -->
      <ul class="flex flex-col gap-2 md:hidden">
        <li
          v-for="row in rows"
          :key="row.id"
          class="rounded-md border border-line bg-surface p-3"
        >
          <div class="flex items-start justify-between gap-2">
            <span class="text-sm text-ink-muted">{{ typeLabel[row.type] ?? row.type }}</span>
            <span
              class="tnum font-medium"
              :class="row.type === 'expense' || row.type === 'transfer_out' ? 'text-clay' : 'text-forest'"
            >
              {{ displayAmount(row) }}
            </span>
          </div>
          <p class="mt-1 text-sm">
            {{ row.description || '(tanpa keterangan)' }}
          </p>
          <p class="mt-1 text-xs text-stone">
            {{ row.fund?.name ?? '-' }} / {{ row.category?.name ?? '-' }} · {{ row.occurred_on }} · {{ row.status }}
          </p>
        </li>
        <li
          v-if="rows.length === 0"
          class="rounded-md border border-line bg-surface p-4 text-ink-muted"
        >
          Belum ada transaksi. Mulai dari form di atas.
        </li>
      </ul>

      <table class="hidden w-full border-collapse text-left text-sm md:table">
        <caption class="sr-only">
          Daftar 50 transaksi terakhir
        </caption>
        <thead>
          <tr class="border-b border-line-strong">
            <th scope="col" class="py-2 pr-4 font-medium">Tanggal</th>
            <th scope="col" class="py-2 pr-4 font-medium">Dana</th>
            <th scope="col" class="py-2 pr-4 font-medium">Kategori</th>
            <th scope="col" class="py-2 pr-4 font-medium">Keterangan</th>
            <th scope="col" class="py-2 pr-4 font-medium">Status</th>
            <th scope="col" class="py-2 text-right font-medium">Nominal</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="border-b border-line"
          >
            <td class="py-2 pr-4">{{ row.occurred_on }}</td>
            <td class="py-2 pr-4">{{ row.fund?.name ?? '-' }}</td>
            <td class="py-2 pr-4">{{ row.category?.name ?? '-' }}</td>
            <td class="py-2 pr-4">{{ row.description || '-' }}</td>
            <td class="py-2 pr-4">{{ row.status }}</td>
            <td
              class="tnum py-2 text-right"
              :class="row.type === 'expense' || row.type === 'transfer_out' ? 'text-clay' : 'text-forest'"
            >
              {{ displayAmount(row) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
