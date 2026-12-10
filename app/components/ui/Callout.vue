<script setup lang="ts">
/** Status/notice block over the global `.bm-callout` styles (main.css). */
defineProps<{
  tone?: 'info' | 'warning' | 'danger'
  title?: string
  live?: boolean
}>()
</script>

<template>
  <div
    class="bm-callout"
    :class="{
      'bm-callout--planned': tone === 'warning',
      'bm-callout--danger': tone === 'danger',
    }"
    :role="tone === 'danger' ? 'alert' : live ? 'status' : undefined"
  >
    <p v-if="title" class="bm-callout__title">{{ title }}</p>
    <slot />
  </div>
</template>
