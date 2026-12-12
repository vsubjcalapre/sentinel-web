import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SiteHeader from '~/components/SiteHeader.vue'
import AppSidebar from '~/components/AppSidebar.vue'
import SiteFooter from '~/components/SiteFooter.vue'
import CookieNotice from '~/components/CookieNotice.vue'
import CookiePreferencesModal from '~/components/CookiePreferencesModal.vue'
import HomePage from '~/pages/index.vue'
import DataDeletionPage from '~/pages/data-deletion.vue'
import type { CookieConsentRecord } from '~/utils/cookieConsent'
import type { UserProfile, UserRole } from '~/types/api'

const mockUser = ref<UserProfile | null>(null)
const mockAccessToken = ref<string | null>(null)
const mockRole = computed<UserRole | null>(() => mockUser.value?.role ?? null)
const mockIsAuthenticated = computed(() => mockUser.value !== null && Boolean(mockAccessToken.value))

const mockConsent = ref<CookieConsentRecord | null>(null)
const mockInitialized = ref(true)
const mockIsModalOpen = ref(false)
const mockOpenModal = vi.fn(() => {
  mockIsModalOpen.value = true
})
const mockCloseModal = vi.fn(() => {
  mockIsModalOpen.value = false
})
const mockAcceptAll = vi.fn(async () => {
  mockConsent.value = {
    version: '1.0',
    necessary: true,
    preferences: true,
    decidedAt: '2026-12-03T12:00:00.000Z',
  }
  mockIsModalOpen.value = false
})
const mockAcceptEssentialOnly = vi.fn(async () => {
  mockConsent.value = {
    version: '1.0',
    necessary: true,
    preferences: false,
    decidedAt: '2026-12-03T12:00:00.000Z',
  }
  mockIsModalOpen.value = false
})
const mockSavePreferences = vi.fn(async (preferences: boolean) => {
  mockConsent.value = {
    version: '1.0',
    necessary: true,
    preferences,
    decidedAt: '2026-12-03T12:00:00.000Z',
  }
  mockIsModalOpen.value = false
})

const mockRouteQuery = ref<Record<string, string>>({})
const mockSignOut = vi.fn(async () => {
  mockUser.value = null
  mockAccessToken.value = null
})
const mockNavigateTo = vi.fn(async () => {})

// Provide Nuxt auto-imports in Vitest component tests
Object.assign(globalThis, {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  navigateTo: mockNavigateTo,
  useRoute: () => ({ path: '/privacy', query: mockRouteQuery.value }),
  useAuthSession: () => ({
    user: mockUser,
    accessToken: mockAccessToken,
    role: mockRole,
    isAuthenticated: mockIsAuthenticated,
    signOut: mockSignOut,
    setSession: (nextUser: UserProfile, token: string) => {
      mockUser.value = nextUser
      mockAccessToken.value = token
    },
    clearSession: () => {
      mockUser.value = null
      mockAccessToken.value = null
    },
  }),
  useCookieConsent: () => ({
    consent: mockConsent,
    initialized: mockInitialized,
    showBanner: computed(() => mockInitialized.value && mockConsent.value === null),
    isModalOpen: mockIsModalOpen,
    initConsent: vi.fn(),
    openModal: mockOpenModal,
    closeModal: mockCloseModal,
    acceptAll: mockAcceptAll,
    acceptEssentialOnly: mockAcceptEssentialOnly,
    savePreferences: mockSavePreferences,
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

describe('shell, cookie consent UI, and data deletion page', () => {
  beforeEach(() => {
    mockUser.value = null
    mockAccessToken.value = null
    mockConsent.value = null
    mockInitialized.value = true
    mockIsModalOpen.value = false
    mockRouteQuery.value = {}
    vi.clearAllMocks()
  })

  const getDesktopNavHrefs = () =>
    mount(SiteHeader, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })
      .findAll('.bm-nav--desktop a')
      .map((a) => a.attributes('href'))

  it('SiteHeader renders product icon and name linking home and toggles mobile menu', async () => {
    const wrapper = mount(SiteHeader, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const homeLink = wrapper.find('a.bm-brand')
    expect(homeLink.exists()).toBe(true)
    expect(homeLink.attributes('href')).toBe('/')
    expect(homeLink.text()).toContain('BioMap Leyte')
    expect(homeLink.find('img, svg').exists()).toBe(true)

    const desktopHrefs = getDesktopNavHrefs()
    expect(desktopHrefs).toContain('/explore')
    expect(desktopHrefs).toContain('/sign-in')
    expect(desktopHrefs).not.toContain('/submit')
    expect(desktopHrefs).not.toContain('/review')
    expect(desktopHrefs).not.toContain('/reports')

    expect(wrapper.find('[data-testid="mobile-nav"]').exists()).toBe(false)
    await wrapper.get('[data-testid="mobile-menu-toggle"]').trigger('click')
    expect(wrapper.find('[data-testid="mobile-nav"]').exists()).toBe(true)
  })

  it('SiteHeader adapts navigation links for Contributor, Reviewer, and Administrator roles', () => {
    mockUser.value = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: false,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-10T08:00:00Z',
      licenseAcceptedAt: '2026-11-10T08:00:00Z',
    }
    mockAccessToken.value = 'mock-contributor'

    const contributorNav = getDesktopNavHrefs()
    expect(contributorNav).toContain('/submit')
    expect(contributorNav).toContain('/my-observations')
    expect(contributorNav).toContain('/profile')
    expect(contributorNav).not.toContain('/review')
    expect(contributorNav).not.toContain('/reports')

    mockUser.value = { ...mockUser.value, role: 'reviewer' }
    const reviewerNav = getDesktopNavHrefs()
    expect(reviewerNav).toContain('/review')
    expect(reviewerNav).not.toContain('/reports')

    mockUser.value = { ...mockUser.value, role: 'administrator' }
    const adminNav = getDesktopNavHrefs()
    expect(adminNav).toContain('/review')
    expect(adminNav).toContain('/reports')
  })

  it('SiteHeader shows Sign out when authenticated and clears session safely', async () => {
    mockUser.value = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: false,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-10T08:00:00Z',
      licenseAcceptedAt: '2026-11-10T08:00:00Z',
    }
    mockAccessToken.value = 'mock-contributor'

    const wrapper = mount(SiteHeader, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const signOutBtn = wrapper.find('[data-testid="nav-sign-out-btn"]')
    expect(signOutBtn.exists()).toBe(true)

    await signOutBtn.trigger('click')
    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).toHaveBeenCalledWith('/', { replace: true })
  })

  it('HomePage renders Explore CTA, compliance links, and restricted-access notice when redirected', async () => {
    mockRouteQuery.value = { notice: 'restricted' }
    const wrapper = mount(HomePage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toContain('/explore')
    expect(hrefs).toContain('/privacy')
    expect(hrefs).toContain('/terms')
    expect(hrefs).toContain('/cookies')
    expect(hrefs).toContain('/data-deletion')
    expect(wrapper.find('[data-testid="restricted-access-notice"]').exists()).toBe(true)
  })

  it('HomePage renders the 3-step verification sequence and compact RA 10173 compliance strip', () => {
    const wrapper = mount(HomePage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const steps = wrapper.find('[data-testid="verification-steps"]')
    expect(steps.exists()).toBe(true)
    expect(steps.text()).toContain('01')
    expect(steps.text()).toContain('02')
    expect(steps.text()).toContain('03')
    expect(steps.text()).toContain('Sensitive Record')

    const strip = wrapper.find('[data-testid="compliance-strip"]')
    expect(strip.exists()).toBe(true)
    const stripHrefs = strip.findAll('a').map((a) => a.attributes('href'))
    expect(stripHrefs).toEqual(['/privacy', '/terms', '/cookies', '/data-deletion'])
  })

  it('SiteFooter renders compliance links, copyright, and opens Manage Cookies modal', async () => {
    const wrapper = mount(SiteFooter, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toContain('/privacy')
    expect(hrefs).toContain('/terms')
    expect(hrefs).toContain('/cookies')
    expect(hrefs).toContain('/data-deletion')
    expect(wrapper.text()).toContain('Makersphere')

    await wrapper.get('[data-testid="footer-manage-cookies"]').trigger('click')
    expect(mockOpenModal).toHaveBeenCalledTimes(1)
  })

  it('CookieNotice shows once when no consent exists and hides after a choice is saved', async () => {
    const wrapper = mount(CookieNotice, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.find('[data-testid="cookie-notice"]').exists()).toBe(true)
    await wrapper.get('[data-testid="banner-essential-only"]').trigger('click')
    expect(mockAcceptEssentialOnly).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="cookie-notice"]').exists()).toBe(false)
  })

  it('CookiePreferencesModal toggles optional preferences and saves via the consent seam', async () => {
    mockIsModalOpen.value = true
    const wrapper = mount(CookiePreferencesModal)

    expect(wrapper.find('[data-testid="cookie-modal"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Strictly Necessary')
    expect(wrapper.text()).toContain('Always Active')

    const checkbox = wrapper.get('[data-testid="modal-preferences-toggle"]')
    await checkbox.setValue(true)
    await wrapper.get('[data-testid="modal-save-preferences"]').trigger('click')

    expect(mockSavePreferences).toHaveBeenCalledWith(true)
    expect(mockIsModalOpen.value).toBe(false)
  })

  it('DataDeletionPage renders the prefilled mailto button and erasure breakdown', () => {
    const wrapper = mount(DataDeletionPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    const btn = wrapper.get('[data-testid="deletion-mailto-btn"]')
    const href = btn.attributes('href') ?? ''
    expect(btn.attributes('href')?.startsWith('mailto:privacy@makersphere.ph?subject=')).toBe(true)
    expect(wrapper.text()).toContain('Hard-deleted')
    expect(wrapper.text()).toContain('Anonymous Contributor')
  })

  it('AppSidebar renders brand, New observation CTA, role-aware links, Privacy Notice, and mobile drawer toggle', async () => {
    const publicWrapper = mount(AppSidebar, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(publicWrapper.get('[data-testid="sidebar-new-observation-cta"]').attributes('href')).toBe(
      '/submit',
    )
    expect(publicWrapper.get('[data-testid="sidebar-privacy-link"]').attributes('href')).toBe(
      '/privacy',
    )

    const publicHrefs = publicWrapper.findAll('aside a').map((a) => a.attributes('href'))
    expect(publicHrefs).toContain('/explore')
    expect(publicHrefs).toContain('/sign-in')
    expect(publicHrefs).not.toContain('/my-observations')
    expect(publicHrefs).not.toContain('/review')
    expect(publicHrefs).not.toContain('/reports')

    await publicWrapper.get('[data-testid="sidebar-mobile-toggle"]').trigger('click')
    expect(publicWrapper.get('[data-testid="app-sidebar"]').classes()).toContain('bm-sidebar--open')

    mockUser.value = {
      displayName: 'Lina Cruz',
      role: 'administrator',
      attributionPreference: 'display_name',
      consentRequired: false,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-01T08:00:00Z',
      licenseAcceptedAt: '2026-11-01T08:00:00Z',
    }
    mockAccessToken.value = 'mock-administrator'

    const adminWrapper = mount(AppSidebar, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })
    const adminHrefs = adminWrapper.findAll('aside a').map((a) => a.attributes('href'))
    expect(adminHrefs).toContain('/my-observations')
    expect(adminHrefs).toContain('/review')
    expect(adminHrefs).toContain('/reports')
    expect(adminHrefs).toContain('/profile')
  })
})
