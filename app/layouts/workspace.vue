<script setup lang="ts">
const { initConsent } = useCookieConsent()

onMounted(() => {
  initConsent()
})
</script>

<template>
  <div class="bm-workspace-shell">
    <AppSidebar />
    <div class="bm-workspace-content">
      <main class="bm-workspace-main">
        <slot />
      </main>
      <SiteFooter />
    </div>
    <CookieNotice />
    <CookiePreferencesModal />
  </div>
</template>

<style scoped>
.bm-workspace-shell {
  background-color: var(--bm-bg-canvas);
  display: flex;
  min-height: 100vh;
}

.bm-workspace-content {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
}

.bm-workspace-main {
  flex: 1 1 auto;
}

@media (max-width: 900px) {
  .bm-workspace-shell {
    flex-direction: column;
  }
}
</style>
