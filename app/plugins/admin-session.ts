// Perpanjang sesi admin secara periodik. Access token Supabase berlaku
// satu jam; tanpa ini sesi putus di tengah kerja bendahara meski
// refresh cookie masih berlaku tujuh hari. Timer hanya hidup di halaman
// admin dan berhenti saat pengguna meninggalkannya. Refresh gagal tidak
// dipaksa: guard server tetap yang memutus.
export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  const route = useRoute()
  let timer: ReturnType<typeof setInterval> | undefined

  function sync() {
    const onAdmin = route.path.startsWith('/admin')
    if (onAdmin && !timer) {
      // 50 menit: sebelum access token 1 jam habis.
      timer = setInterval(() => {
        $fetch('/api/auth/refresh', { method: 'POST' }).catch(() => {})
      }, 50 * 60 * 1000)
    }
    else if (!onAdmin && timer) {
      clearInterval(timer)
      timer = undefined
    }
  }

  watch(() => route.path, sync, { immediate: true })
})
