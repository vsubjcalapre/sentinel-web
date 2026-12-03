<script setup lang="ts">
const { initConsent } = useCookieConsent()

onMounted(() => {
  initConsent()
})
</script>

<template>
  <div class="bm-shell">
    <SiteHeader />
    <main class="bm-main">
      <slot />
    </main>
    <SiteFooter />
    <CookieNotice />
    <CookiePreferencesModal />
  </div>
</template>
