<script setup lang="ts">
// Halaman login tanpa shell admin: belum ada sesi, jadi nav admin tidak berguna
definePageMeta({ layout: false })
// Halaman login admin. Tanpa registrasi publik (D6): akun dibuat manual.
const email = ref('')
const password = ref('')
const errorMessage = ref('')
const submitting = ref(false)

async function submit() {
  submitting.value = true
  errorMessage.value = ''
  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { email: email.value, password: password.value }
    })
    await navigateTo('/admin')
  } catch (error) {
    errorMessage.value = error instanceof Error && 'statusCode' in error
      ? 'Email atau kata sandi salah'
      : 'Gagal masuk. Periksa koneksi lalu coba lagi.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="mx-auto flex w-full max-w-sm flex-col gap-4 px-4 py-10">
    <h1 class="font-serif text-2xl">
      Masuk Admin
    </h1>

    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <label class="flex flex-col gap-1">
        <span class="text-sm text-ink-muted">Email</span>
        <input
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          required
          class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
      </label>

      <label class="flex flex-col gap-1">
        <span class="text-sm text-ink-muted">Kata sandi</span>
        <input
          v-model="password"
          type="password"
          name="password"
          autocomplete="current-password"
          required
          class="min-h-11 rounded-sm border border-line-strong bg-surface px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
      </label>

      <p
        v-if="errorMessage"
        class="text-sm text-clay"
        role="alert"
      >
        {{ errorMessage }}
      </p>

      <button
        type="submit"
        :disabled="submitting"
        class="min-h-11 rounded-md bg-forest px-4 text-base text-white hover:bg-forest-strong disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      >
        {{ submitting ? 'Memeriksa...' : 'Masuk' }}
      </button>
    </form>
  </section>
</template>
