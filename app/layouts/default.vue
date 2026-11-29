<script setup lang="ts">
// Layout publik. Di bawah 1024px: kepala halaman ringkas + navigasi bawah
// melayang. Di 1024px ke atas: navbar atas statis, tanpa blur
// (DESIGN §4.6 butir 5). Item menu sama di kedua bentuk.
const { t, locale } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const route = useRoute()

// path tanpa prefix locale, untuk menentukan item aktif di nav bawah
const activePath = computed(() => route.path.replace(/^\/en(?=\/|$)/, '') || '/')

const navItems = computed(() => [
  { to: localePath('/'), icon: 'home' as const, label: t('nav.home'), active: activePath.value === '/' },
  { to: localePath('/laporan'), icon: 'report' as const, label: t('nav.report'), active: activePath.value.startsWith('/laporan') },
  { to: localePath('/transaksi'), icon: 'ledger' as const, label: t('nav.transactions'), active: activePath.value === '/transaksi' },
  { to: localePath('/donasi'), icon: 'donate' as const, label: t('nav.donate'), active: activePath.value === '/donasi' }
])

// Galeri tujuan kelima: muncul di navbar atas (1024px+) dan di panel
// "Lainnya" pada pil melayang, karena 320px hanya muat 4 item berlabel
// (AGENTS §3.5 butir 7).
const galleryItem = computed(() => ({
  to: localePath('/galeri'),
  icon: 'report' as const,
  label: t('nav.gallery'),
  active: activePath.value === '/galeri'
}))

const switchTarget = computed(() => switchLocalePath(locale.value === 'id' ? 'en' : 'id'))
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <header class="border-b border-line bg-surface">
      <!-- Navbar atas, 1024px ke atas: statis, tanpa blur. -->
      <div class="mx-auto hidden w-full max-w-5xl items-center gap-6 px-6 py-3 lg:flex">
        <NuxtLink
          :to="localePath('/')"
          class="flex items-center gap-3 text-ink"
        >
          <svg
            class="h-8 w-8 text-forest"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <path d="M4 20V11l8-6 8 6v9" />
            <path d="M10 20v-5h4v5" />
          </svg>
          <span>
            <span class="block font-serif text-lg leading-tight">{{ t('brand') }}</span>
            <span class="block text-xs text-ink-muted">{{ t('home.subtitle') }}</span>
          </span>
        </NuxtLink>

        <nav
          class="flex items-center gap-1"
          aria-label="Navigasi utama"
        >
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="flex min-h-11 items-center gap-2 rounded-md px-3 text-base text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            active-class="bg-forest/10 font-semibold text-forest"
          >
            <AppIcon :name="item.icon" />
            {{ item.label }}
          </NuxtLink>
          <NuxtLink
            :to="galleryItem.to"
            class="flex min-h-11 items-center gap-2 rounded-md px-3 text-base text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
            active-class="bg-forest/10 font-semibold text-forest"
          >
            <AppIcon :name="galleryItem.icon" />
            {{ galleryItem.label }}
          </NuxtLink>
        </nav>

        <NuxtLink
          :to="switchTarget"
          class="ml-auto inline-flex min-h-11 items-center text-sm text-ink-muted hover:text-forest"
        >
          {{ locale === 'id' ? 'English' : 'Indonesia' }}
        </NuxtLink>
      </div>

      <!-- Kepala ringkas, di bawah 1024px: logo + tombol bahasa saja. -->
      <div class="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 sm:px-6 lg:hidden">
        <NuxtLink
          :to="localePath('/')"
          class="flex min-w-0 items-center gap-2.5 text-ink"
        >
          <svg
            class="h-7 w-7 shrink-0 text-forest"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <path d="M4 20V11l8-6 8 6v9" />
            <path d="M10 20v-5h4v5" />
          </svg>
          <span class="truncate font-serif text-base">{{ t('brand') }}</span>
        </NuxtLink>

        <NuxtLink
          :to="switchTarget"
          class="km-link ml-auto inline-flex min-h-11 shrink-0 items-center text-sm"
        >
          {{ locale === 'id' ? 'English' : 'Indonesia' }}
        </NuxtLink>
      </div>
    </header>

    <main class="mx-auto w-full max-w-3xl px-4 py-6 pb-32 sm:px-6 sm:py-8 lg:max-w-5xl lg:py-14 lg:pb-14">
      <slot />
    </main>

    <FloatingNav
      :items="navItems"
      :more="[galleryItem]"
    />
  </div>
</template>
