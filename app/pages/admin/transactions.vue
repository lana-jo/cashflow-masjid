<script setup lang="ts">
// Halaman transaksi admin: semua tambah/ubah/hapus/transfer lewat modal,
// daftar tetap sebagai konteks di belakangnya. Bendahara sering memasukkan
// 20 transaksi sekali duduk (SPEC §5.1), jadi "Simpan dan tambah lagi"
// membuka modal baru dengan dana dan kategori tetap terpilih.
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
  attachmentCount?: number
}

interface CatalogResponse { funds: FundRow[], categories: CategoryRow[] }

const { data: catalog } = await useFetch<CatalogResponse>('/api/admin/funds')

const funds = computed(() => catalog.value?.funds ?? [])
const categories = computed(() => catalog.value?.categories ?? [])

const saving = ref(false)
const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

function setFeedback(tone: 'ok' | 'error', message: string) {
  feedbackTone.value = tone
  feedback.value = message
}

// ---- Modal tambah ----

const addModalOpen = ref(false)

const form = reactive({
  type: 'income' as 'income' | 'expense' | 'opening',
  fundId: '',
  categoryId: '',
  amount: '',
  occurredOn: new Date().toISOString().slice(0, 10),
  description: '',
  status: 'draft' as 'draft' | 'published'
})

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

function openAdd() {
  form.amount = ''
  form.description = ''
  addModalOpen.value = true
}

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

    setFeedback('ok', 'Transaksi tersimpan')
    if (again) {
      // Modal baru, isian nominal dan keterangan kosong; dana, kategori,
      // jenis, dan tanggal tetap untuk input beruntun.
      form.amount = ''
      form.description = ''
    } else {
      addModalOpen.value = false
    }
    await refresh()
  } catch (error) {
    setFeedback('error', `Gagal menyimpan: ${error instanceof Error ? error.message : 'tidak diketahui'}`)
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

function isOutflow(type: string): boolean {
  return type === 'expense' || type === 'transfer_out'
}

interface AttachmentRow {
  id: string
  storage_path: string
  mime: string
  size_bytes: string
  redaction_status: string
  caption: string | null
  is_gallery: boolean
}

type RowModal =
  | { mode: 'closed' }
  | { mode: 'edit', row: TransactionRow }
  | { mode: 'delete', row: TransactionRow }
  | { mode: 'transfer' }
  | { mode: 'attachments', row: TransactionRow }
  | { mode: 'blur', row: TransactionRow, attachment: AttachmentRow }

const rowModal = ref<RowModal>({ mode: 'closed' })
const rowSaving = ref(false)

const editForm = reactive({
  amount: '',
  occurredOn: '',
  description: ''
})

function openEdit(row: TransactionRow) {
  // Nominal ditampilkan apa adanya (sudah diformat BigInt); form mengirim
  // kembali string yang diparse server lewat parseAmount.
  editForm.amount = row.amount
  editForm.occurredOn = row.occurred_on
  editForm.description = row.description
  rowModal.value = { mode: 'edit', row }
}

function openDelete(row: TransactionRow) {
  rowModal.value = { mode: 'delete', row }
}

function openTransfer() {
  // Isi kedua select dengan dua dana pertama yang berbeda; tanpa ini
  // select kosong dan tombol "Catat transfer" disabled sampai pengguna
  // memilih manual, padahal form tambah transaksi sudah prefill.
  const [first, second] = funds.value
  transferForm.fromFundId = first?.id ?? ''
  transferForm.toFundId = second?.id ?? ''
  transferForm.amount = ''
  transferForm.description = ''
  rowModal.value = { mode: 'transfer' }
}

const transferForm = reactive({
  fromFundId: '',
  toFundId: '',
  amount: '',
  occurredOn: new Date().toISOString().slice(0, 10),
  description: ''
})

watch(() => transferForm.fromFundId, (value) => {
  if (transferForm.toFundId === value) {
    transferForm.toFundId = funds.value.find((fund) => fund.id !== value)?.id ?? ''
  }
})

async function submitEdit(row: TransactionRow) {
  rowSaving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/transactions/${row.id}`, {
      method: 'PATCH',
      body: {
        amount: editForm.amount,
        occurredOn: editForm.occurredOn,
        description: editForm.description
      }
    })
    rowModal.value = { mode: 'closed' }
    setFeedback('ok', 'Transaksi diubah')
    await refresh()
  } catch (err) {
    setFeedback('error', `Gagal mengubah: ${err instanceof Error ? err.message : 'tidak diketahui'}`)
  } finally {
    rowSaving.value = false
  }
}

async function publishRow(row: TransactionRow) {
  if (rowSaving.value) return
  rowSaving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/transactions/${row.id}`, {
      method: 'PATCH',
      body: { status: 'published' }
    })
    setFeedback('ok', 'Transaksi diterbitkan')
    await refresh()
  } catch (err) {
    setFeedback('error', `Gagal menerbitkan: ${err instanceof Error ? err.message : 'tidak diketahui'}`)
  } finally {
    rowSaving.value = false
  }
}

async function deleteRow(row: TransactionRow) {
  rowSaving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/transactions/${row.id}`, { method: 'DELETE' })
    rowModal.value = { mode: 'closed' }
    setFeedback('ok', 'Transaksi dihapus (soft delete, riwayat audit tetap ada)')
    await refresh()
  } catch (err) {
    setFeedback('error', `Gagal menghapus: ${err instanceof Error ? err.message : 'tidak diketahui'}`)
  } finally {
    rowSaving.value = false
  }
}

async function submitTransfer() {
  rowSaving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/transfer', {
      method: 'POST',
      body: {
        fromFundId: transferForm.fromFundId,
        toFundId: transferForm.toFundId,
        amount: transferForm.amount,
        occurredOn: transferForm.occurredOn,
        description: transferForm.description
      }
    })
    rowModal.value = { mode: 'closed' }
    setFeedback('ok', 'Transfer tercatat di dua dana')
    await refresh()
  } catch (err) {
    setFeedback('error', `Transfer gagal: ${err instanceof Error ? err.message : 'tidak diketahui'}`)
  } finally {
    rowSaving.value = false
  }
}

const rowModalTitle = computed(() => {
  switch (rowModal.value.mode) {
    case 'edit': return 'Ubah transaksi'
    case 'delete': return 'Hapus transaksi'
    case 'transfer': return 'Transfer antar dana'
    case 'attachments': return 'Bukti transaksi'
    case 'blur': return 'Edit redaksi lampiran'
    default: return ''
  }
})

// ---- Lampiran (bukti) ----

const attachments = ref<AttachmentRow[]>([])
const attachmentsLoading = ref(false)
const uploadError = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

async function openAttachments(row: TransactionRow) {
  rowModal.value = { mode: 'attachments', row }
  attachments.value = []
  uploadError.value = ''
  await loadAttachments(row)
}

async function loadAttachments(row: TransactionRow) {
  attachmentsLoading.value = true
  try {
    const res = await $fetch<{ attachments: AttachmentRow[] }>(
      `/api/admin/transactions/${row.id}/attachments`
    )
    attachments.value = res.attachments
  } catch (error) {
    uploadError.value = `Gagal membaca lampiran: ${error instanceof Error ? error.message : 'tidak diketahui'}`
  } finally {
    attachmentsLoading.value = false
  }
}

async function onFileChosen(event: Event) {
  const row = rowModal.value.mode === 'attachments' ? rowModal.value.row : null
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!row || !file) return

  uploadError.value = ''
  try {
    // Kompresi di browser: WebP, EXIF hilang, thumbnail terpisah.
    const { original } = await compressForUpload(file)
    const form = new FormData()
    form.append('file', original.blob, 'receipt.webp')
    form.append('width', String(original.width))
    form.append('height', String(original.height))
    await $fetch(`/api/admin/transactions/${row.id}/attachments`, {
      method: 'POST',
      body: form
    })
    setFeedback('ok', 'Bukti terunggah. Blur data pribadi sebelum menerbitkan.')
    await loadAttachments(row)
    await refresh()
  } catch (error) {
    uploadError.value = `Gagal mengunggah: ${error instanceof Error ? error.message : 'tidak diketahui'}`
  } finally {
    input.value = ''
  }
}

function openBlur(row: TransactionRow, attachment: AttachmentRow) {
  rowModal.value = { mode: 'blur', row, attachment }
}

async function deleteAttachment(row: TransactionRow, attachment: AttachmentRow) {
  uploadError.value = ''
  try {
    await $fetch(
      `/api/admin/transactions/${row.id}/attachments/${attachment.id}`,
      { method: 'DELETE' }
    )
    await loadAttachments(row)
    await refresh()
  } catch (error) {
    uploadError.value = `Gagal menghapus: ${error instanceof Error ? error.message : 'tidak diketahui'}`
  }
}

async function toggleGallery(row: TransactionRow, attachment: AttachmentRow) {
  uploadError.value = ''
  try {
    await $fetch(
      `/api/admin/transactions/${row.id}/attachments/${attachment.id}`,
      { method: 'PATCH', body: { isGallery: !attachment.is_gallery } }
    )
    await loadAttachments(row)
  } catch (error) {
    uploadError.value = `Gagal mengubah galeri: ${error instanceof Error ? error.message : 'tidak diketahui'}`
  }
}

function attachmentUrl(row: TransactionRow, attachment: AttachmentRow): string {
  return `/api/admin/transactions/${row.id}/attachments/${attachment.id}`
}

function onBlurred() {
  const modal = rowModal.value
  if (modal.mode === 'blur') {
    setFeedback('ok', 'Lampiran diizinkan terbit')
    void loadAttachments(modal.row)
    void refresh()
  }
  rowModal.value = { mode: 'closed' }
}
</script>

<template>
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="ledger"
        :size="28"
        class="text-forest"
      />
      Transaksi
    </h1>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        class="km-btn km-btn-primary"
        @click="openAdd"
      >
        Tambah transaksi
      </button>
      <button
        type="button"
        class="km-btn km-btn-secondary"
        @click="openTransfer"
      >
        Transfer
      </button>
    </div>

    <p
      v-if="feedback"
      :class="feedbackTone === 'ok' ? 'text-forest' : 'text-clay'"
      role="status"
    >
      {{ feedback }}
    </p>

    <div class="km-rule pt-5">
      <h2 class="km-eyebrow">
        50 transaksi terakhir
      </h2>

      <!-- Daftar berlabel di bawah 640px; tabel penuh di atasnya (AGENTS 3.5). -->
      <ul class="mt-2 flex flex-col md:hidden">
        <li
          v-for="row in rows"
          :key="row.id"
          class="border-b border-line py-3"
        >
          <div class="flex items-baseline justify-between gap-3">
            <span class="text-sm text-ink-muted">{{ typeLabel[row.type] ?? row.type }}</span>
            <span
              class="tnum font-serif text-xl font-semibold"
              :class="isOutflow(row.type) ? 'text-clay' : 'text-ink'"
            >
              {{ displayAmount(row) }}
            </span>
          </div>
          <p class="mt-1 text-base">
            {{ row.description || '(tanpa keterangan)' }}
          </p>
          <p class="mt-1 text-xs text-stone">
            {{ row.fund?.name ?? '-' }} / {{ row.category?.name ?? '-' }} · {{ row.occurred_on }} · {{ row.status }}
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              class="km-link km-link-action text-xs"
              @click="openEdit(row)"
            >
              Ubah
            </button>
            <button
              type="button"
              class="km-link km-link-action text-xs"
              @click="openAttachments(row)"
            >
              Bukti{{ row.attachmentCount ? ` (${row.attachmentCount})` : '' }}
            </button>
            <button
              v-if="row.status === 'draft'"
              type="button"
              :disabled="rowSaving"
              class="km-link km-link-action text-xs"
              @click="publishRow(row)"
            >
              Terbitkan
            </button>
            <button
              type="button"
              class="km-link km-link-action text-xs text-clay"
              @click="openDelete(row)"
            >
              Hapus
            </button>
          </div>
        </li>
        <li
          v-if="rows.length === 0"
          class="py-3 text-ink-muted"
        >
          Belum ada transaksi. Mulai dari form di atas.
        </li>
      </ul>

      <table class="mt-2 hidden w-full border-collapse text-left text-sm md:table">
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
            <th scope="col" class="py-2 pr-4 text-right font-medium">Nominal</th>
            <th scope="col" class="py-2 font-medium">Aksi</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="border-b border-line"
          >
            <td class="py-2.5 pr-4">{{ row.occurred_on }}</td>
            <td class="py-2.5 pr-4">{{ row.fund?.name ?? '-' }}</td>
            <td class="py-2.5 pr-4">{{ row.category?.name ?? '-' }}</td>
            <td class="py-2.5 pr-4">{{ row.description || '-' }}</td>
            <td class="py-2.5 pr-4">{{ row.status }}</td>
            <td
              class="tnum py-2.5 pr-4 text-right"
              :class="isOutflow(row.type) ? 'text-clay' : 'text-ink'"
            >
              {{ displayAmount(row) }}
            </td>
            <td class="py-2.5">
              <div class="flex gap-2">
                <button
                  type="button"
                  class="km-link km-link-action text-xs"
                  @click="openEdit(row)"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  class="km-link km-link-action text-xs"
                  @click="openAttachments(row)"
                >
                  Bukti{{ row.attachmentCount ? ` (${row.attachmentCount})` : '' }}
                </button>
                <button
                  v-if="row.status === 'draft'"
                  type="button"
                  :disabled="rowSaving"
                  class="km-link km-link-action text-xs"
                  @click="publishRow(row)"
                >
                  Terbitkan
                </button>
                <button
                  type="button"
                  class="km-link km-link-action text-xs text-clay"
                  @click="openDelete(row)"
                >
                  Hapus
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <KmModal
      :open="['edit', 'delete', 'transfer'].includes(rowModal.mode)"
      :title="rowModalTitle"
      @close="rowModal = { mode: 'closed' }"
    >
      <!-- Ubah transaksi -->
      <form
        v-if="rowModal.mode === 'edit'"
        class="flex flex-col gap-4"
        @submit.prevent="submitEdit(rowModal.row)"
      >
        <p class="text-sm text-ink-muted">
          {{ typeLabel[rowModal.row.type] ?? rowModal.row.type }} · {{ rowModal.row.fund?.name }} / {{ rowModal.row.category?.name }}
        </p>

        <label class="km-field">
          <span class="km-label">Nominal</span>
          <input
            v-model="editForm.amount"
            inputmode="numeric"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Tanggal</span>
          <input
            v-model="editForm.occurredOn"
            type="date"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Keterangan</span>
          <input
            v-model="editForm.description"
            type="text"
            maxlength="500"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="rowSaving"
          class="km-btn km-btn-primary"
        >
          {{ rowSaving ? 'Menyimpan...' : 'Simpan perubahan' }}
        </button>
      </form>

      <!-- Hapus transaksi: konfirmasi di modal, bukan confirm() browser -->
      <div
        v-else-if="rowModal.mode === 'delete'"
        class="flex flex-col gap-4"
      >
        <p>
          Hapus transaksi
          <span class="tnum font-semibold">{{ displayAmount(rowModal.row) }}</span>
          {{ rowModal.row.description ? `"${rowModal.row.description}"` : '' }}?
        </p>
        <p class="text-sm text-ink-muted">
          Transaksi ditandai terhapus, bukan dihilangkan. Riwayat audit tetap ada. Periode yang sudah ditutup menolak penghapusan.
        </p>
        <div class="flex gap-2">
          <button
            type="button"
            :disabled="rowSaving"
            class="km-btn km-btn-danger"
            @click="deleteRow(rowModal.row)"
          >
            {{ rowSaving ? 'Menghapus...' : 'Hapus' }}
          </button>
          <button
            type="button"
            class="km-btn km-btn-secondary"
            @click="rowModal = { mode: 'closed' }"
          >
            Batal
          </button>
        </div>
      </div>

      <!-- Transfer antar dana -->
      <form
        v-else-if="rowModal.mode === 'transfer'"
        class="flex flex-col gap-4"
        @submit.prevent="submitTransfer"
      >
        <p class="text-sm text-ink-muted">
          Tercatat sebagai dua baris: keluar dari dana asal, masuk ke dana tujuan, nominal sama.
        </p>

        <label class="km-field">
          <span class="km-label">Dari dana</span>
          <select
            v-model="transferForm.fromFundId"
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
          <span class="km-label">Ke dana</span>
          <select
            v-model="transferForm.toFundId"
            required
            class="km-input"
          >
            <option
              v-for="fund in funds.filter((f) => f.id !== transferForm.fromFundId)"
              :key="fund.id"
              :value="fund.id"
            >
              {{ fund.name }}
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Nominal</span>
          <input
            v-model="transferForm.amount"
            inputmode="numeric"
            placeholder="50000, 50.000, atau 50rb"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Tanggal</span>
          <input
            v-model="transferForm.occurredOn"
            type="date"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Keterangan</span>
          <input
            v-model="transferForm.description"
            type="text"
            maxlength="500"
            required
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="rowSaving || !transferForm.fromFundId || !transferForm.toFundId || transferForm.fromFundId === transferForm.toFundId"
          class="km-btn km-btn-primary"
        >
          {{ rowSaving ? 'Menyimpan...' : 'Catat transfer' }}
        </button>
      </form>
    </KmModal>

    <!-- Bukti transaksi: daftar lampiran, unggah, dan tombol redaksi -->
    <KmModal
      :open="rowModal.mode === 'attachments'"
      title="Bukti transaksi"
      @close="rowModal = { mode: 'closed' }"
    >
      <div
        v-if="rowModal.mode === 'attachments'"
        class="flex flex-col gap-4"
      >
        <p class="text-sm text-ink-muted">
          Maksimum 3 foto per transaksi, 5 MB per foto. Setiap foto wajib diblur
          dulu sebelum ikut terbit.
        </p>

        <ul
          v-if="attachments.length > 0"
          class="flex flex-col"
        >
          <li
            v-for="attachment in attachments"
            :key="attachment.id"
            class="flex items-center gap-3 border-b border-line py-3"
          >
            <img
              :src="attachmentUrl(rowModal.row, attachment)"
              :alt="attachment.caption || 'Bukti transaksi'"
              class="h-16 w-16 shrink-0 object-cover"
              loading="lazy"
            >
            <div class="min-w-0 flex-1">
              <p class="text-sm">
                {{ attachment.caption || 'Tanpa keterangan' }}
              </p>
              <p class="mt-0.5 text-xs text-stone">
                {{ Math.round(Number(attachment.size_bytes) / 1024) }} KB ·
                {{ attachment.redaction_status === 'pending'
                  ? 'belum diblur, tidak terbit'
                  : attachment.redaction_status === 'redacted'
                    ? 'sudah diblur'
                    : 'tanpa data pribadi' }}
              </p>
            </div>
            <div class="flex shrink-0 gap-2">
              <button
                type="button"
                class="km-link km-link-action text-xs"
                @click="openBlur(rowModal.row, attachment)"
              >
                {{ attachment.redaction_status === 'pending' ? 'Blur' : 'Ubah redaksi' }}
              </button>
              <button
                type="button"
                class="km-link km-link-action text-xs"
                @click="toggleGallery(rowModal.row, attachment)"
              >
                {{ attachment.is_gallery ? 'Keluarkan dari galeri' : 'Tampilkan di galeri' }}
              </button>
              <button
                type="button"
                class="km-link km-link-action text-xs text-clay"
                @click="deleteAttachment(rowModal.row, attachment)"
              >
                Hapus
              </button>
            </div>
          </li>
        </ul>
        <p
          v-else-if="!attachmentsLoading"
          class="text-sm text-ink-muted"
        >
          Belum ada bukti. Unggah nota atau kwitansi di bawah.
        </p>

        <p
          v-if="uploadError"
          class="text-sm text-clay"
          role="alert"
        >
          {{ uploadError }}
        </p>

        <label class="km-field">
          <span class="km-label">Tambah bukti</span>
          <input
            ref="fileInput"
            type="file"
            accept="image/webp,image/jpeg,image/png,capture=environment"
            class="km-input"
            :disabled="attachments.length >= 3 || rowModal.row.status === 'published'"
            @change="onFileChosen"
          >
          <span class="text-xs text-stone">
            {{ rowModal.row.status === 'published'
              ? 'Transaksi sudah terbit; bukti ditambahkan sebelum penerbitan.'
              : 'Foto dikompresi otomatis di perangkat ini.' }}
          </span>
        </label>
      </div>
    </KmModal>

    <!-- Editor blur: modal terpisah supaya panel gambarnya lebih besar
         dari modal form biasa. -->
    <KmModal
      :open="rowModal.mode === 'blur'"
      title="Edit redaksi lampiran"
      @close="rowModal = { mode: 'closed' }"
    >
      <BlurEditor
        v-if="rowModal.mode === 'blur'"
        :src="attachmentUrl(rowModal.row, rowModal.attachment)"
        :transaction-id="rowModal.row.id"
        :attachment-id="rowModal.attachment.id"
        @saved="onBlurred"
        @cancel="openAttachments(rowModal.row)"
      />
    </KmModal>

    <!-- Tambah transaksi: modal terpisah dari modal aksi baris supaya
         "Simpan dan tambah lagi" bisa membukanya kembali dengan isian
         dana/kategori tetap terpilih. -->
    <KmModal
      :open="addModalOpen"
      title="Tambah transaksi"
      @close="addModalOpen = false"
    >
      <form
        class="flex flex-col gap-4"
        @submit.prevent="save(false)"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="km-field">
            <span class="km-label">Jenis</span>
            <select
              v-model="form.type"
              class="km-input"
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

          <label class="km-field">
            <span class="km-label">Dana</span>
            <select
              v-model="form.fundId"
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
            <span class="km-label">Kategori</span>
            <select
              v-model="form.categoryId"
              required
              class="km-input"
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

          <label class="km-field">
            <span class="km-label">Tanggal</span>
            <input
              v-model="form.occurredOn"
              type="date"
              required
              class="km-input"
            >
          </label>

          <label class="km-field sm:col-span-2">
            <span class="km-label">Nominal</span>
            <input
              v-model="form.amount"
              inputmode="numeric"
              placeholder="50000, 50.000, atau 50rb"
              required
              class="km-input"
            >
          </label>

          <label class="km-field sm:col-span-2">
            <span class="km-label">
              Keterangan{{ form.type === 'expense' || form.type === 'opening' ? ' (wajib)' : '' }}
            </span>
            <input
              v-model="form.description"
              type="text"
              maxlength="500"
              class="km-input"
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
            class="km-btn km-btn-primary flex-1"
          >
            {{ saving ? 'Menyimpan...' : 'Simpan transaksi' }}
          </button>
          <button
            type="button"
            :disabled="saving || !form.fundId || !form.categoryId"
            class="km-btn km-btn-secondary sm:flex-none"
            @click="save(true)"
          >
            Simpan dan tambah lagi
          </button>
        </div>
      </form>
    </KmModal>
  </section>
</template>
