import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import {
  dismissCookieBannerIfPresent,
  navigateViaSidebar,
  signInAsMockPersona,
  stubMapTiles,
} from './helpers'

test.describe('Flow 5: Administrator Unclaim, Reports, and CSV Export', () => {
  test('unclaims another Reviewer Observation, inspects <5 suppressed Reports, and exports privacy-thresholded CSV', async ({
    page,
  }) => {
    await stubMapTiles(page)

    // 1. Sign in as Administrator directly to /review and unclaim obs-review-004 (held by Dr. Marco Reyes).
    await signInAsMockPersona(page, 'administrator', '/review')
    await dismissCookieBannerIfPresent(page)
    await expect(page.getByTestId('review-queue-page')).toBeVisible()

    await page.getByTestId('select-item-obs-review-004').click()
    await expect(page.getByTestId('admin-other-claim-copy')).toBeVisible()
    await page.getByTestId('detail-unclaim-btn').click()
    await expect(page.getByTestId('unclaim-modal')).toBeVisible()
    await page.getByTestId('unclaim-confirm-btn').click()
    await expect(page.getByTestId('unclaim-modal')).toBeHidden()
    await expect(page.getByTestId('detail-status-badge')).toContainText(/Submitted/i)

    // 2. Navigate via sidebar to /reports, switch date presets, and assert <5 suppression.
    await navigateViaSidebar(page, '/reports')
    await expect(page).toHaveURL(/\/reports/)
    await expect(page.getByTestId('reports-page')).toBeVisible()
    await expect(page.getByTestId('table-by-status')).toBeVisible()
    await expect(page.getByTestId('table-by-category')).toBeVisible()
    await expect(page.getByTestId('table-by-month')).toBeVisible()

    await page.getByTestId('preset-90d').click()
    const suppressedBadges = page.getByTestId('suppressed-count')
    expect(await suppressedBadges.count()).toBeGreaterThan(0)
    await expect(suppressedBadges.first()).toContainText('<5')

    // 3. Export CSV and verify downloaded file preserves <5 suppression and never leaks 1..4.
    const downloadPromise = page.waitForEvent('download')
    await page.getByTestId('export-csv-btn').click()
    const download = await downloadPromise

    expect(download.suggestedFilename()).toMatch(/^biomap-leyte-report-.*\.csv$/)
    const filePath = await download.path()
    expect(filePath).toBeTruthy()

    const csv = readFileSync(filePath!, 'utf8')
    expect(csv).toContain(',<5')
    for (const line of csv.trim().split(/\r?\n/).slice(1)) {
      const [section, , countCell] = line.split(',')
      if (section === 'status' || section === 'category' || section === 'month') {
        if (countCell !== '<5') {
          const parsed = Number(countCell)
          expect(parsed === 0 || parsed >= 5).toBe(true)
        }
      }
    }
  })
})
