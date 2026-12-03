import {
  loadCookieConsent,
  saveCookieConsent,
  type CookieConsentRecord,
} from '~/utils/cookieConsent'

export function useCookieConsent() {
  const consent = useState<CookieConsentRecord | null>('bm-cookie-consent', () => null)
  const initialized = useState<boolean>('bm-cookie-consent-init', () => false)
  const isModalOpen = useState<boolean>('bm-cookie-modal-open', () => false)

  const initConsent = () => {
    if (initialized.value) {
      return
    }
    consent.value = loadCookieConsent()
    initialized.value = true
  }

  const showBanner = computed(() => initialized.value && consent.value === null)

  const openModal = () => {
    isModalOpen.value = true
  }

  const closeModal = () => {
    isModalOpen.value = false
  }

  const acceptAll = async () => {
    consent.value = await saveCookieConsent({ preferences: true })
    isModalOpen.value = false
  }

  const acceptEssentialOnly = async () => {
    consent.value = await saveCookieConsent({ preferences: false })
    isModalOpen.value = false
  }

  const savePreferences = async (preferences: boolean) => {
    consent.value = await saveCookieConsent({ preferences })
    isModalOpen.value = false
  }

  return {
    consent,
    initialized,
    showBanner,
    isModalOpen,
    initConsent,
    openModal,
    closeModal,
    acceptAll,
    acceptEssentialOnly,
    savePreferences,
  }
}
