<script setup lang="ts">
// Mustahik dan penyaluran zakat. Dua seksi di satu halaman karena
// keduanya dibaca bersamaan: bendahara memilih penerima lalu mencatat
// penyaluran. NIK tidak pernah tampil di daftar; hanya lewat tombol
// "Lihat NIK" yang memanggil endpoint terpisah dan di-cache di memori
// sampai modal ditutup.
import { formatIDR } from '~~/shared/money'
import { asnafLabels, type Asnaf } from '~~/shared/zakat-schemas'
definePageMeta({ layout: 'admin' })

interface MustahikRow {
  id: string
  name: string
  asnaf: Asnaf
  address: string | null
  phone: string | null
  notes: string | null
  is_active: boolean
  totalDistributed: string
  distributionCount: number
  hasNik: boolean
}

interface FundRow { id: string, code: string, name: string, kind: string }

interface DistributionRow {
  id: string
  asnaf: Asnaf
  amount: string
  distributed_on: string
  notes: string | null
  fund: { code: string, name: string } | null
  mustahik: { id: string, name: string } | null
}

const { data: mustahikData, error: mustahikError, refresh: refreshMustahik } =
  await useFetch<{ mustahik: MustahikRow[] }>('/api/admin/mustahik', { lazy: true })

const { data: distData, error: distError, refresh: refreshDist } =
  await useFetch<{ distributions: DistributionRow[] }>('/api/admin/distributions', { lazy: true })

const { data: fundsData } = await useFetch<{ funds: FundRow[] }>('/api/admin/funds')

const mustahik = computed(() => mustahikData.value?.mustahik ?? [])
const distributions = computed(() => distData.value?.distributions ?? [])
const zakatFunds = computed(() => (fundsData.value?.funds ?? []).filter((f) => f.kind === 'zakat'))

const notConfigured = computed(() => {
  const cause = (mustahikError.value ?? distError.value) as { statusCode?: number } | null
  return cause?.statusCode === 503
})

const feedback = ref('')
const feedbackTone = ref<'ok' | 'error'>('ok')

function setFeedback(tone: 'ok' | 'error', message: string) {
  feedbackTone.value = tone
  feedback.value = message
}

function amountLabel(value: string): string {
  try {
    return formatIDR(BigInt(value), 'id')
  } catch {
    return value
  }
}

// ---- Modal ----

type ModalState =
  | { mode: 'closed' }
  | { mode: 'add-mustahik' }
  | { mode: 'edit-mustahik', row: MustahikRow }
  | { mode: 'add-distribution', row?: MustahikRow }

const modal = ref<ModalState>({ mode: 'closed' })
const saving = ref(false)

const modalTitle = computed(() => {
  switch (modal.value.mode) {
    case 'add-mustahik': return 'Tambah mustahik'
    case 'edit-mustahik': return 'Ubah mustahik'
    case 'add-distribution': return 'Catat penyaluran'
    default: return ''
  }
})

// ---- Form mustahik ----

const mustahikForm = reactive({
  name: '',
  asnaf: 'fakir' as Asnaf,
  nik: '',
  address: '',
  phone: '',
  notes: ''
})

function openAddMustahik() {
  mustahikForm.name = ''
  mustahikForm.asnaf = 'fakir'
  mustahikForm.nik = ''
  mustahikForm.address = ''
  mustahikForm.phone = ''
  mustahikForm.notes = ''
  modal.value = { mode: 'add-mustahik' }
}

function openEditMustahik(row: MustahikRow) {
  mustahikForm.name = row.name
  mustahikForm.asnaf = row.asnaf
  // NIK tidak pernah dikirim server; dikosongkan. Mengetik NIK baru
  // mengganti, membiarkannya kosong tidak mengubah apa pun.
  mustahikForm.nik = ''
  mustahikForm.address = row.address ?? ''
  mustahikForm.phone = row.phone ?? ''
  mustahikForm.notes = row.notes ?? ''
  modal.value = { mode: 'edit-mustahik', row }
}

async function saveMustahik() {
  saving.value = true
  feedback.value = ''
  try {
    if (modal.value.mode === 'add-mustahik') {
      await $fetch('/api/admin/mustahik', {
        method: 'POST',
        body: {
          name: mustahikForm.name,
          asnaf: mustahikForm.asnaf,
          nik: mustahikForm.nik || undefined,
          address: mustahikForm.address || undefined,
          phone: mustahikForm.phone || undefined,
          notes: mustahikForm.notes || undefined
        }
      })
      setFeedback('ok', 'Mustahik ditambahkan')
    } else if (modal.value.mode === 'edit-mustahik') {
      await $fetch(`/api/admin/mustahik/${modal.value.row.id}`, {
        method: 'PATCH',
        body: {
          name: mustahikForm.name,
          asnaf: mustahikForm.asnaf,
          nik: mustahikForm.nik,
          address: mustahikForm.address || null,
          phone: mustahikForm.phone || null,
          notes: mustahikForm.notes || null
        }
      })
      setFeedback('ok', 'Mustahik diubah')
    }
    modal.value = { mode: 'closed' }
    await refreshMustahik()
  } catch (error) {
    setFeedback('error', `Gagal menyimpan: ${error instanceof Error ? error.message : 'tidak diketahui'}`)
  } finally {
    saving.value = false
  }
}

async function toggleActive(row: MustahikRow) {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch(`/api/admin/mustahik/${row.id}`, {
      method: 'PATCH',
      body: { isActive: !row.is_active }
    })
    setFeedback('ok', row.is_active ? 'Mustahik dinonaktifkan' : 'Mustahik diaktifkan')
    await refreshMustahik()
  } catch (error) {
    setFeedback('error', `Gagal mengubah status: ${error instanceof Error ? error.message : 'tidak diketahui'}`)
  } finally {
    saving.value = false
  }
}

// ---- NIK ----

const revealedNik = ref<Record<string, string | null>>({})
const nikLoading = ref('')

async function revealNik(row: MustahikRow) {
  if (revealedNik.value[row.id] !== undefined) {
    // Sembunyikan lagi: data sensitif tidak dibiarkan di layar.
    revealedNik.value = Object.fromEntries(
      Object.entries(revealedNik.value).filter(([key]) => key !== row.id)
    )
    return
  }
  nikLoading.value = row.id
  try {
    const res = await $fetch<{ nik: string | null }>(`/api/admin/mustahik/${row.id}/nik`)
    revealedNik.value = { ...revealedNik.value, [row.id]: res.nik }
  } catch (error) {
    setFeedback('error', `NIK tidak bisa dibaca: ${error instanceof Error ? error.message : 'tidak diketahui'}`)
  } finally {
    nikLoading.value = ''
  }
}

function maskedNik(nik: string | null): string {
  if (!nik) return 'tidak diisi'
  // Tampilkan empat digit terakhir saja, pola yang lazim untuk data pribadi.
  return `••••••••••••${nik.slice(-4)}`
}

// ---- Form penyaluran ----

const distForm = reactive({
  fundId: '',
  mustahikId: '',
  amount: '',
  distributedOn: new Date().toISOString().slice(0, 10),
  notes: ''
})

function openAddDistribution(row?: MustahikRow) {
  distForm.fundId = zakatFunds.value[0]?.id ?? ''
  distForm.mustahikId = row?.id ?? ''
  distForm.amount = ''
  distForm.distributedOn = new Date().toISOString().slice(0, 10)
  distForm.notes = ''
  modal.value = { mode: 'add-distribution', row }
}

async function saveDistribution() {
  saving.value = true
  feedback.value = ''
  try {
    await $fetch('/api/admin/distributions', {
      method: 'POST',
      body: {
        fundId: distForm.fundId,
        mustahikId: distForm.mustahikId,
        amount: distForm.amount,
        distributedOn: distForm.distributedOn,
        notes: distForm.notes || undefined
      }
    })
    setFeedback('ok', 'Penyaluran tercatat dan pengeluaran zakat dibuat otomatis')
    modal.value = { mode: 'closed' }
    await Promise.all([refreshMustahik(), refreshDist()])
  } catch (error) {
    setFeedback('error', `Gagal mencatat penyaluran: ${error instanceof Error ? error.message : 'tidak diketahui'}`)
  } finally {
    saving.value = false
  }
}

const activeMustahik = computed(() => mustahik.value.filter((m) => m.is_active))
</script>

<template>
  <section class="flex flex-col gap-8">
    <h1 class="flex items-center gap-3 font-serif text-3xl">
      <AppIcon
        name="zakat"
        :size="28"
        class="text-forest"
      />
      Zakat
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
        Data zakat belum bisa dibaca
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        Database belum terhubung. Selesaikan penyiapan Supabase lebih dulu.
      </p>
    </div>

    <template v-else>
      <div
        v-if="zakatFunds.length === 0"
        class="km-notice"
      >
        <p class="font-medium">
          Belum ada dana zakat
        </p>
        <p class="mt-1 text-sm text-ink-muted">
          Buat dana bertipe Zakat di halaman Dana sebelum mencatat penyaluran.
        </p>
        <NuxtLink
          to="/admin/funds"
          class="km-link mt-2 inline-block text-sm"
        >
          Buka halaman Dana
        </NuxtLink>
      </div>

      <!-- Mustahik -->
      <div class="km-rule pt-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="km-eyebrow">
            Mustahik
          </h2>
          <button
            type="button"
            class="km-btn km-btn-primary"
            @click="openAddMustahik"
          >
            Tambah mustahik
          </button>
        </div>

        <ul
          v-if="mustahik.length > 0"
          class="mt-3 flex flex-col"
        >
          <li
            v-for="row in mustahik"
            :key="row.id"
            class="border-b border-line py-3"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-base">
                  {{ row.name }}
                  <span
                    v-if="!row.is_active"
                    class="ml-2 text-xs text-stone"
                  >nonaktif</span>
                </p>
                <p class="mt-0.5 text-sm text-ink-muted">
                  {{ asnafLabels[row.asnaf] }} · {{ row.distributionCount }} penyaluran ·
                  <span class="tnum">{{ amountLabel(row.totalDistributed) }}</span>
                </p>
                <p
                  v-if="row.address || row.phone"
                  class="mt-0.5 text-xs text-stone"
                >
                  {{ [row.address, row.phone].filter(Boolean).join(' · ') }}
                </p>
                <p
                  v-if="revealedNik[row.id] !== undefined"
                  class="mt-1 tnum text-sm"
                >
                  NIK: {{ maskedNik(revealedNik[row.id] ?? null) }}
                </p>
              </div>
              <div class="flex shrink-0 flex-wrap gap-2">
                <button
                  v-if="revealedNik[row.id] === undefined"
                  type="button"
                  class="km-link km-link-action text-xs"
                  :disabled="!row.hasNik || nikLoading === row.id"
                  @click="revealNik(row)"
                >
                  {{ !row.hasNik ? 'tanpa NIK' : nikLoading === row.id ? 'Memuat...' : 'Lihat NIK' }}
                </button>
                <button
                  v-else
                  type="button"
                  class="km-link km-link-action text-xs"
                  @click="revealNik(row)"
                >
                  Sembunyikan NIK
                </button>
                <button
                  type="button"
                  class="km-link km-link-action text-xs"
                  @click="openEditMustahik(row)"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  class="km-link km-link-action text-xs"
                  :disabled="saving"
                  @click="toggleActive(row)"
                >
                  {{ row.is_active ? 'Nonaktifkan' : 'Aktifkan' }}
                </button>
                <button
                  v-if="row.is_active && zakatFunds.length > 0"
                  type="button"
                  class="km-link km-link-action text-xs"
                  @click="openAddDistribution(row)"
                >
                  Salurkan
                </button>
              </div>
            </div>
          </li>
        </ul>
        <p
          v-else
          class="mt-3 text-sm text-ink-muted"
        >
          Belum ada mustahik. Tambahkan penerima zakat terlebih dahulu.
        </p>
      </div>

      <!-- Penyaluran -->
      <div class="km-rule pt-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="km-eyebrow">
            Penyaluran
          </h2>
          <button
            type="button"
            class="km-btn km-btn-secondary"
            :disabled="activeMustahik.length === 0 || zakatFunds.length === 0"
            @click="openAddDistribution()"
          >
            Catat penyaluran
          </button>
        </div>

        <ul
          v-if="distributions.length > 0"
          class="mt-3 flex flex-col"
        >
          <li
            v-for="row in distributions"
            :key="row.id"
            class="flex flex-wrap items-baseline justify-between gap-2 border-b border-line py-3"
          >
            <div class="min-w-0">
              <p class="text-base">
                {{ row.mustahik?.name ?? '(mustahik dihapus)' }}
                <span class="text-sm text-ink-muted">· {{ asnafLabels[row.asnaf] }}</span>
              </p>
              <p class="mt-0.5 text-xs text-stone">
                {{ row.distributed_on }} · {{ row.fund?.name ?? '-' }}{{ row.notes ? ` · ${row.notes}` : '' }}
              </p>
            </div>
            <p class="tnum shrink-0 font-serif text-lg font-semibold text-clay">
              − {{ amountLabel(row.amount) }}
            </p>
          </li>
        </ul>
        <p
          v-else
          class="mt-3 text-sm text-ink-muted"
        >
          Belum ada penyaluran tercatat.
        </p>
      </div>
    </template>

    <!-- Modal mustahik -->
    <KmModal
      :open="modal.mode === 'add-mustahik' || modal.mode === 'edit-mustahik'"
      :title="modalTitle"
      @close="modal = { mode: 'closed' }"
    >
      <form
        class="flex flex-col gap-4"
        @submit.prevent="saveMustahik"
      >
        <label class="km-field">
          <span class="km-label">Nama</span>
          <input
            v-model="mustahikForm.name"
            type="text"
            required
            maxlength="120"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Asnaf</span>
          <select
            v-model="mustahikForm.asnaf"
            class="km-input"
          >
            <option
              v-for="(label, value) in asnafLabels"
              :key="value"
              :value="value"
            >
              {{ label }}
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">
            NIK
            {{ modal.mode === 'edit-mustahik' ? '(kosongkan bila tidak diubah)' : '(opsional)' }}
          </span>
          <input
            v-model="mustahikForm.nik"
            inputmode="numeric"
            maxlength="16"
            autocomplete="off"
            class="km-input"
          >
          <span class="text-xs text-stone">16 digit. Disimpan terenkripsi, tidak tampil di daftar.</span>
        </label>

        <label class="km-field">
          <span class="km-label">Alamat (opsional)</span>
          <input
            v-model="mustahikForm.address"
            type="text"
            maxlength="300"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Telepon (opsional)</span>
          <input
            v-model="mustahikForm.phone"
            inputmode="tel"
            maxlength="40"
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Catatan (opsional)</span>
          <input
            v-model="mustahikForm.notes"
            type="text"
            maxlength="500"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Simpan mustahik' }}
        </button>
      </form>
    </KmModal>

    <!-- Modal penyaluran -->
    <KmModal
      :open="modal.mode === 'add-distribution'"
      title="Catat penyaluran"
      @close="modal = { mode: 'closed' }"
    >
      <form
        class="flex flex-col gap-4"
        @submit.prevent="saveDistribution"
      >
        <p class="text-sm text-ink-muted">
          Penyaluran otomatis membuat satu pengeluaran di dana zakat. Angka
          laporan penyaluran dan laporan kas tidak bisa berbeda.
        </p>

        <label class="km-field">
          <span class="km-label">Dana zakat</span>
          <select
            v-model="distForm.fundId"
            required
            class="km-input"
          >
            <option
              v-for="fund in zakatFunds"
              :key="fund.id"
              :value="fund.id"
            >
              {{ fund.name }}
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Mustahik</span>
          <select
            v-model="distForm.mustahikId"
            required
            class="km-input"
          >
            <option
              v-for="row in activeMustahik"
              :key="row.id"
              :value="row.id"
            >
              {{ row.name }} · {{ asnafLabels[row.asnaf] }}
            </option>
          </select>
        </label>

        <label class="km-field">
          <span class="km-label">Nominal</span>
          <input
            v-model="distForm.amount"
            inputmode="numeric"
            placeholder="500000, 500.000, atau 500rb"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Tanggal penyaluran</span>
          <input
            v-model="distForm.distributedOn"
            type="date"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Catatan (opsional)</span>
          <input
            v-model="distForm.notes"
            type="text"
            maxlength="500"
            class="km-input"
          >
        </label>

        <button
          type="submit"
          :disabled="saving || !distForm.fundId || !distForm.mustahikId"
          class="km-btn km-btn-primary"
        >
          {{ saving ? 'Menyimpan...' : 'Catat penyaluran' }}
        </button>
      </form>
    </KmModal>
  </section>
</template>
