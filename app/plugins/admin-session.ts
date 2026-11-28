// Interceptor sesi admin: bila API admin balas 401, coba perpanjang
// sesi dari refresh cookie lalu ulangi request sekali. Tanpa ini sesi
// putus tiap jam di tengah kerja bendahara meski refresh cookie masih
// berlaku. Refresh yang gagal dibiarkan 401 naik ke pemanggil.
export default defineNuxtPlugin(() => {
  const $customFetch = $fetch.create({
    onResponseError({ request, response, options }) {
      const url = typeof request === 'string' ? request : request.url
      const isAdminApi = typeof url === 'string' && url.startsWith('/api/admin/')
      if (response.status === 401 && isAdminApi && !options.retry) {
        return $fetch('/api/auth/refresh', { method: 'POST' })
          .then(() => {
            options.retry = 1
          })
          .catch(() => {
            // refresh gagal: biarkan 401 asli sampai ke pemanggil
          })
      }
    }
  })

  return {
    provide: {
      adminFetch: $customFetch
    }
  }
})
