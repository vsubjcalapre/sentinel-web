<script setup lang="ts">
import logoUrl from '~/assets/logo.svg'

withDefaults(defineProps<{ size?: number }>(), { size: 36 })
</script>

<template>
  <img
    :src="logoUrl"
    :width="size"
    :height="size"
    alt=""
    aria-hidden="true"
    class="ui-owl"
  />
</template>

<style scoped>
.ui-owl {
  display: block;
  flex-shrink: 0;
  object-fit: contain;
}
</style>
