import { expect, test } from '@playwright/test'
import { dismissCookieBannerIfPresent, signInAsMockPersona, stubMapTiles } from './helpers'

test.describe('Flow 4: Reviewer Queue, Claim, Inspection, and Decisions', () => {
  test('blocks self-claim, claims another Contributor Observation, inspects Exact Location and AI Analysis, links Taxon, toggles Sensitive Record, and executes Approve, Request Changes, and Reject', async ({
    page,
  }) => {
    await stubMapTiles(page)

    await signInAsMockPersona(page, 'reviewer', '/review')
    await dismissCookieBannerIfPresent(page)
    await expect(page.getByTestId('review-queue-page')).toBeVisible()

    // 1. Self-claim is blocked on Reviewer's own Observation (obs-review-003).
    await page.getByTestId('select-item-obs-review-003').click()
    await expect(page.getByTestId('self-claim-notice')).toBeVisible()
    await expect(page.getByTestId('detail-claim-btn')).toBeHidden()

    // 2. Claim another Contributor's Observation (obs-review-001), inspect, toggle sensitivity, link Taxon, and Approve.
    await page.getByTestId('select-item-obs-review-001').click()
    await page.getByTestId('detail-claim-btn').click()
    await page.getByTestId('open-review-workspace-link').click()

    await expect(page).toHaveURL(/\/review\/obs-review-001/)
    await expect(page.getByTestId('exact-location-card')).toBeVisible()
    await expect(page.getByTestId('exact-coordinates')).toBeVisible()
    await expect(page.getByTestId('ai-analysis-card')).toBeVisible()
    await expect(page.getByTestId('ai-disclaimer-label')).toContainText('AI-assisted suggestion')

    // Link a curated Taxon and toggle Sensitive Record.
    await page.getByTestId('taxon-search-input').fill('Kingfisher')
    await page.getByTestId('taxon-option-taxon-kingfisher').click()
    await expect(page.getByTestId('selected-taxon-badge')).toContainText('Collared Kingfisher')

    // Toggle Sensitive Record off and back on (obs-review-001 starts sensitive).
    await expect(page.getByTestId('header-sensitive-badge')).toBeVisible()
    await page.getByTestId('sensitivity-switch').click()
    await expect(page.getByTestId('header-sensitive-badge')).toBeHidden()
    await page.getByTestId('sensitivity-switch').click()
    await expect(page.getByTestId('header-sensitive-badge')).toBeVisible()

    // Approve the Observation (redirects back to Review Queue with confirmation banner).
    await page.getByTestId('decision-choice-approve').click()
    await page.getByTestId('decision-submit-btn').click()
    await expect(page).toHaveURL(/\/review/)
    await expect(page.getByTestId('review-action-banner')).toContainText(/approved/i)

    // 3. Claim obs-review-002 and Request Changes (verifying reason is required).
    await page.getByTestId('select-item-obs-review-002').click()
    await page.getByTestId('detail-claim-btn').click()
    await page.getByTestId('open-review-workspace-link').click()

    await expect(page).toHaveURL(/\/review\/obs-review-002/)
    await page.getByTestId('decision-choice-request_changes').click()
    await page.getByTestId('decision-submit-btn').click()
    await expect(page.getByTestId('decision-reason-error')).toBeVisible()

    await page
      .getByTestId('decision-reason-input')
      .fill('Please include a closer photo of the wing markings for verification.')
    await page.getByTestId('decision-submit-btn').click()
    await expect(page).toHaveURL(/\/review/)
    await expect(page.getByTestId('review-action-banner')).toContainText(/changes requested/i)

    // 4. Reject already-claimed obs-review-004 with required reason + confirmation modal.
    await page.getByTestId('select-item-obs-review-004').click()
    await page.getByTestId('open-review-workspace-link').click()

    await expect(page).toHaveURL(/\/review\/obs-review-004/)
    await page.getByTestId('decision-choice-reject').click()
    await page.getByTestId('decision-submit-btn').click()
    await expect(page.getByTestId('decision-reason-error')).toBeVisible()

    await page
      .getByTestId('decision-reason-input')
      .fill('Subject cannot be verified as wildlife from the submitted photograph.')
    await page.getByTestId('decision-submit-btn').click()
    await expect(page.getByTestId('reject-modal')).toBeVisible()
    await page.getByTestId('reject-confirm-btn').click()
    await expect(page).toHaveURL(/\/review/)
    await expect(page.getByTestId('review-action-banner')).toContainText(/rejected/i)
  })
})
