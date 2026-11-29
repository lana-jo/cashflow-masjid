<script setup lang="ts">
// Satu set ikon monoline, stroke 1,5-1,7px, warna currentColor
// (DESIGN.md §7 butir 2). Tidak ada emoji dan tidak ada dua set ikon
// bercampur: nama yang tidak dikenal tidak menggambar apa pun.
type IconName = 'home' | 'report' | 'ledger' | 'donate' | 'settings' | 'periods' | 'funds' | 'export' | 'logout' | 'chevron-down' | 'zakat' | 'import'

defineProps<{
  name: IconName
  size?: number
}>()
</script>

<template>
  <svg
    class="km-icon"
    :width="size ?? 20"
    :height="size ?? 20"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="name === 'home'">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M10 21v-5h4v5" />
    </template>
    <template v-else-if="name === 'report'">
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M8 15V9" />
      <path d="M13 15V6" />
      <path d="M18 15v-4" />
    </template>
    <template v-else-if="name === 'ledger'">
      <path d="M5 4h14v16H5z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
      <path d="M9 16h3" />
    </template>
    <template v-else-if="name === 'donate'">
      <path d="M12 20.5S4.5 16 4.5 10.2A3.8 3.8 0 0 1 12 7.4a3.8 3.8 0 0 1 7.5 2.8c0 5.8-7.5 10.3-7.5 10.3z" />
    </template>
    <template v-else-if="name === 'settings'">
      <path d="M4 7h7" />
      <path d="M15 7h5" />
      <path d="M13 5v4" />
      <path d="M4 12h4" />
      <path d="M12 12h8" />
      <path d="M10 10v4" />
      <path d="M4 17h9" />
      <path d="M17 17h3" />
      <path d="M15 15v4" />
    </template>
    <template v-else-if="name === 'periods'">
      <path d="M4 6h16v14H4z" />
      <path d="M4 10h16" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
    </template>
    <template v-else-if="name === 'funds'">
      <path d="M4 8.5 12 4l8 4.5-8 4.5z" />
      <path d="M4 12.5 12 17l8-4.5" />
      <path d="M4 16.5 12 21l8-4.5" />
    </template>
    <template v-else-if="name === 'export'">
      <path d="M12 3v11" />
      <path d="M8 10.5 12 14.5l4-4" />
      <path d="M5 17v3h14v-3" />
    </template>
    <template v-else-if="name === 'logout'">
      <path d="M14 4H5v16h9" />
      <path d="M12 12h9" />
      <path d="M18 9l3 3-3 3" />
    </template>
    <template v-else-if="name === 'chevron-down'">
      <path d="M6 9l6 6 6-6" />
    </template>
    <template v-else-if="name === 'zakat'">
      <!-- Tangan menerima: penyaluran zakat ke mustahik. -->
      <path d="M3 14h4l4 3h5a2 2 0 0 0 0-4h-3" />
      <path d="M7 14V9l5-4 5 4v5" />
      <path d="M17 13h4" />
    </template>
    <template v-else-if="name === 'import'">
      <!-- Panah masuk ke dokumen: impor berkas. -->
      <path d="M12 3v11" />
      <path d="M8 10.5 12 6.5l4 4" />
      <path d="M5 17v3h14v-3" />
    </template>
  </svg>
</template>
