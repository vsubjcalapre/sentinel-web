import { expect, test } from '@playwright/test'
import {
  dismissCookieBannerIfPresent,
  navigateViaSidebar,
  SAMPLE_JPEG_BUFFER,
  signInAsMockPersona,
  stubMapTiles,
} from './helpers'

test.describe('Flow 3: Contributor Onboarding, Submission, and Observation Lifecycle', () => {
  test('gates /submit until Contributor Consent, then submits a Sensitive Record, updates profile, edits Needs Changes, retries failed AI, and withdraws before Claim', async ({
    page,
  }) => {
    await stubMapTiles(page)

    // 1. Sign in as an unconsented New Contributor targeting /submit -> redirected to /onboarding/consent.
    await signInAsMockPersona(page, 'newcomer', '/submit')
    await dismissCookieBannerIfPresent(page)

    await expect(page).toHaveURL(/\/onboarding\/consent/)
    await expect(page.getByTestId('contributor-consent-form')).toBeVisible()

    // Complete Contributor Consent onboarding (explicit Attribution Preference choice required).
    await page.getByTestId('consent-display-name-input').fill('Mike Santos')
    await page.getByRole('radio', { name: 'Show my display name' }).check()
    await page.getByTestId('consent-privacy-checkbox').click()
    await page.getByTestId('consent-license-checkbox').click()
    await page.getByTestId('consent-submit-btn').click()

    // Redirected back to /submit once consent is recorded.
    await expect(page).toHaveURL(/\/submit$/)
    await expect(page.getByTestId('submit-observation-form')).toBeVisible()

    // 2. Submit a Sensitive Record Observation and view own AI suggestion.
    await page.getByTestId('photo-file-input').setInputFiles({
      name: 'tarsier-observation.jpg',
      mimeType: 'image/jpeg',
      buffer: SAMPLE_JPEG_BUFFER,
    })
    await expect(page.getByTestId('photo-preview-list')).toBeVisible()

    // Enter Exact Location via Manual coordinates mode.
    await page.getByTestId('location-mode-manual').click()
    await page.getByTestId('manual-lat-input').fill('11.1234')
    await page.getByTestId('manual-lng-input').fill('124.8765')

    // Select a sensitive-by-default Taxon (Philippine Tarsier).
    await page.getByTestId('wildlife-category-select').selectOption('mammal')
    await page.getByRole('radio', { name: /curated taxon|taxon/i }).check()
    await page.getByTestId('taxon-select').selectOption('taxon-tarsier')
    await expect(page.getByTestId('sensitive-locked-badge')).toBeVisible()

    await page
      .getByTestId('field-notes-textarea')
      .fill('Spotted clinging to a vertical sapling at dusk.')
    await page.getByTestId('submit-observation-btn').click()

    await expect(page.getByTestId('submit-confirmation-panel')).toBeVisible()
    await expect(page.getByTestId('submit-ai-analysis-panel')).toBeVisible()

    // 3. Enter Workspace and update Profile and Attribution Preference.
    await page.getByTestId('nav-workspace-cta').click()
    await expect(page).toHaveURL(/\/explore/)
    await navigateViaSidebar(page, '/profile')
    await expect(page).toHaveURL(/\/profile/)
    await expect(page.getByTestId('profile-display-name-input')).toBeVisible()
    await page.getByTestId('profile-display-name-input').fill('Mike Leyte')
    await page.getByTestId('profile-attribution-switch').click()
    await page.getByTestId('profile-save-btn').click()
    await expect(page.getByTestId('profile-save-feedback')).toBeVisible()
    await expect(page.getByTestId('profile-attribution-preview')).toContainText(
      'Anonymous Contributor',
    )

    // 4. Manage My Observations: edit in Needs Changes, retry failed AI Analysis, and withdraw before Claim.
    await navigateViaSidebar(page, '/my-observations')
    await expect(page).toHaveURL(/\/my-observations/)
    await expect(page.getByTestId('my-observations-page')).toBeVisible()

    // Edit & resubmit an Observation in Needs Changes (obs-mine-001) and inspect its AI Analysis.
    await page.getByTestId('observation-row-obs-mine-001').click()
    await expect(page.getByTestId('detail-ai-box')).toBeVisible()
    await expect(page.getByTestId('detail-ai-disclaimer')).toContainText('AI-assisted suggestion')
    await page.getByTestId('edit-resubmit-btn').click()
    await expect(page.getByTestId('observation-edit-form')).toBeVisible()
    await page
      .getByTestId('edit-field-notes-input')
      .fill('Updated field notes with clearer habitat context.')
    await page.getByTestId('edit-submit-btn').click()
    await expect(page.getByTestId('my-observations-action-banner')).toBeVisible()

    // Select unclaimed Submitted Observation with failed AI Analysis (obs-mine-002): retry AI, then withdraw.
    await page.getByTestId('observation-row-obs-mine-002').click()
    await expect(page.getByTestId('detail-ai-failed')).toBeVisible()
    await page.getByTestId('retry-ai-btn').click()
    await expect(page.getByTestId('detail-ai-suggestions')).toBeVisible()

    await page.getByTestId('withdraw-btn').click()
    await expect(page.getByTestId('withdraw-modal')).toBeVisible()
    await page.getByTestId('withdraw-confirm-btn').click()
    await expect(page.getByTestId('withdraw-modal')).toBeHidden()
    await expect(page.getByTestId('detail-status-badge')).toContainText(/Withdrawn/i)

    // Confirm a claimed Observation (obs-mine-003) cannot be withdrawn.
    await page.getByTestId('observation-row-obs-mine-003').click()
    await expect(page.getByTestId('withdraw-locked-note')).toBeVisible()
  })
})
