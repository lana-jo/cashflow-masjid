<script setup lang="ts">
// Atribut <html lang> dan dir mengikuti locale aktif. Tanpa ini HTML
// yang dikirim berupa <html> polos: pembaca layar salah melafalkan
// Bahasa Indonesia, dan alat terjemahan salah mengenali bahasa halaman.
const i18nHead = useLocaleHead({ lang: true, dir: true })
useHead(() => ({
  htmlAttrs: { lang: i18nHead.value.htmlAttrs.lang, dir: i18nHead.value.htmlAttrs.dir }
}))
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
