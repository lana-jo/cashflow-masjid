<script setup lang="ts">
// Halaman login tanpa shell admin: belum ada sesi, jadi nav admin tidak
// berguna. Satu panel di tengah, nama aplikasi di atas form.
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
  <main class="flex min-h-dvh items-center justify-center bg-paper px-4 py-10">
    <section class="w-full max-w-sm">
      <div class="mb-8 flex items-center gap-3">
        <svg
          class="h-9 w-9 text-forest"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path d="M4 20V11l8-6 8 6v9" />
          <path d="M10 20v-5h4v5" />
        </svg>
        <div>
          <p class="font-serif text-xl leading-tight">
            Admin Keuangan
          </p>
          <p class="text-sm text-ink-muted">
            Masuk sebagai bendahara
          </p>
        </div>
      </div>

      <h1 class="sr-only">
        Masuk Admin
      </h1>

      <form
        class="flex flex-col gap-4"
        @submit.prevent="submit"
      >
        <label class="km-field">
          <span class="km-label">Email</span>
          <input
            v-model="email"
            type="email"
            name="email"
            autocomplete="email"
            required
            class="km-input"
          >
        </label>

        <label class="km-field">
          <span class="km-label">Kata sandi</span>
          <input
            v-model="password"
            type="password"
            name="password"
            autocomplete="current-password"
            required
            class="km-input"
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
          class="km-btn km-btn-primary mt-2"
        >
          {{ submitting ? 'Memeriksa...' : 'Masuk' }}
        </button>
      </form>

      <NuxtLink
        to="/"
        class="km-link mt-8 inline-block text-sm"
      >
        Kembali ke halaman publik
      </NuxtLink>
    </section>
  </main>
</template>
