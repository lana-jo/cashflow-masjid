<script setup lang="ts">
// Layout publik. Di bawah 1024px: kepala halaman ringkas + navigasi bawah
// melayang. Di 1024px ke atas: sidebar statis, tanpa blur (DESIGN §4.6
// butir 5). Item menu sama di kedua bentuk, bukan menu berbeda.
const { t, locale } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()

const navItems = computed(() => [
  { to: localePath('/'), icon: 'home' as const, label: t('nav.home') },
  { to: localePath('/laporan'), icon: 'report' as const, label: t('nav.report') },
  { to: localePath('/transaksi'), icon: 'ledger' as const, label: t('nav.transactions') },
  { to: localePath('/donasi'), icon: 'donate' as const, label: t('nav.donate') }
])

const switchTarget = computed(() => switchLocalePath(locale.value === 'id' ? 'en' : 'id'))
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink">
    <!-- Sidebar desktop: statis, tanpa blur, tanpa radius khusus. -->
    <aside
      class="fixed inset-y-0 left-0 z-30 hidden w-(--sidebar-width) flex-col border-r border-line bg-surface px-5 py-6 lg:flex"
    >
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
        class="mt-8 flex flex-col gap-1"
        aria-label="Navigasi utama"
      >
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex min-h-11 items-center gap-3 rounded-md px-3 text-base text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
          active-class="bg-forest/10 font-semibold text-forest"
        >
          <AppIcon :name="item.icon" />
          {{ item.label }}
        </NuxtLink>
      </nav>

      <NuxtLink
        :to="switchTarget"
        class="mt-auto inline-flex min-h-11 items-center self-start text-sm text-ink-muted hover:text-forest"
      >
        {{ locale === 'id' ? 'English' : 'Indonesia' }}
      </NuxtLink>
    </aside>

    <div class="lg:pl-(--sidebar-width)">
      <header class="border-b border-line bg-paper lg:hidden">
        <div class="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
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

      <main class="mx-auto w-full max-w-3xl px-4 py-6 pb-32 sm:px-6 sm:py-8 lg:py-14 lg:pb-14">
        <slot />
      </main>
    </div>

    <FloatingNav />
  </div>
</template>
