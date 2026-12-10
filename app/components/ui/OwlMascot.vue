<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 36 })
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    class="ui-owl"
  >
    <path
      d="M11 13L14.5 6.5L18 12M29 13L25.5 6.5L22 12"
      stroke="#5A3D28"
      stroke-width="2.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <ellipse cx="20" cy="22" rx="13" ry="12.5" fill="#5A3D28" />
    <ellipse cx="20" cy="25" rx="8.2" ry="8" fill="#EFE9DC" />
    <circle cx="15" cy="18" r="4.5" fill="#FFFFFF" stroke="#3B2618" stroke-width="1.5" />
    <circle cx="25" cy="18" r="4.5" fill="#FFFFFF" stroke="#3B2618" stroke-width="1.5" />
    <circle cx="15.4" cy="18" r="2" fill="#2C1D13" />
    <circle cx="24.6" cy="18" r="2" fill="#2C1D13" />
    <circle cx="16.1" cy="17.2" r="0.65" fill="#FFFFFF" />
    <circle cx="25.3" cy="17.2" r="0.65" fill="#FFFFFF" />
    <path d="M18 21.5L20 24.5L22 21.5Z" fill="#D49B38" />
    <path
      d="M15.5 34L17 36.5M24.5 34L23 36.5"
      stroke="#D49B38"
      stroke-width="2"
      stroke-linecap="round"
    />
  </svg>
</template>

<style scoped>
.ui-owl {
  flex-shrink: 0;
}
</style>
