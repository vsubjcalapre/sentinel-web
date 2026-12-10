<script setup lang="ts">
/** Button over the global `.bm-btn` styles, with a busy state that keeps its width stable. */
const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'bark' | 'secondary' | 'ghost'
    type?: 'button' | 'submit'
    busy?: boolean
    busyLabel?: string
    disabled?: boolean
  }>(),
  { variant: 'primary', type: 'button', busy: false, busyLabel: undefined, disabled: false },
)

const isDisabled = computed(() => props.disabled || props.busy)
</script>

<template>
  <button
    :type="type"
    class="bm-btn"
    :class="`bm-btn--${variant}`"
    :disabled="isDisabled"
    :aria-busy="busy || undefined"
  >
    <template v-if="busy && busyLabel">{{ busyLabel }}</template>
    <slot v-else />
  </button>
</template>
