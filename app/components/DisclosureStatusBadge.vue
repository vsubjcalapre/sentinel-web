<script setup lang="ts">
import type { DisclosureStatus } from '~/data/compliance'

defineProps<{
  status: DisclosureStatus
}>()
</script>

<template>
  <span
    class="bm-badge"
    :class="status === 'active' ? 'bm-badge--active' : 'bm-badge--planned'"
  >
    {{ status === 'active' ? 'Active now' : 'Planned' }}
  </span>
</template>
