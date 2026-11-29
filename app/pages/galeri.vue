<script setup lang="ts">
// Galeri dokumentasi kegiatan. Hanya foto yang sengaja ditandai bendahara
// (is_gallery) dan sudah melewati redaksi muncul di sini; foto bukti nota
// tidak pernah masuk galeri. Tidak ada angka keuangan di halaman ini.
interface GalleryItem {
  attachment_id: string
  caption: string | null
  occurred_on: string
  created_at: string
}

interface GalleryResponse {
  items: GalleryItem[]
}

const { t, locale } = useI18n()
const { data, error } = await useFetch<GalleryResponse>('/api/public/gallery')

useHead({ title: () => t('nav.gallery') })

const notConfigured = computed(() => {
  const cause = error.value as { statusCode?: number } | null
  return cause?.statusCode === 503
})

const items = computed(() => data.value?.items ?? [])

function dayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  return new Intl.DateTimeFormat(locale.value === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date)
}
</script>

<template>
  <section class="flex flex-col gap-8">
    <header class="flex flex-col gap-1">
      <h1 class="font-serif text-3xl leading-tight sm:text-4xl">
        {{ t('gallery.title') }}
      </h1>
      <p class="max-w-prose text-base text-ink-muted">
        {{ t('gallery.subtitle') }}
      </p>
    </header>

    <div
      v-if="notConfigured"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('gallery.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('gallery.empty_hint') }}
      </p>
    </div>

    <p
      v-else-if="error"
      class="km-notice km-notice-error text-sm text-clay"
      role="alert"
    >
      {{ t('gallery.unavailable') }}
    </p>

    <div
      v-else-if="items.length === 0"
      class="km-notice"
    >
      <p class="font-medium">
        {{ t('gallery.empty') }}
      </p>
      <p class="mt-1 text-sm text-ink-muted">
        {{ t('gallery.empty_hint') }}
      </p>
    </div>

    <ul
      v-else
      class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
    >
      <li
        v-for="item in items"
        :key="item.attachment_id"
      >
        <a
          :href="`/api/public/attachments/${item.attachment_id}`"
          target="_blank"
          rel="noopener"
          class="block"
        >
          <img
            :src="`/api/public/attachments/${item.attachment_id}`"
            :alt="item.caption || t('gallery.photo_alt')"
            class="aspect-[4/3] w-full object-cover"
            loading="lazy"
          >
        </a>
        <p
          v-if="item.caption"
          class="mt-2 text-sm"
        >
          {{ item.caption }}
        </p>
        <p class="mt-1 text-xs text-stone">
          {{ dayLabel(item.occurred_on) }}
        </p>
      </li>
    </ul>
  </section>
</template>
