import { expect, test } from '@playwright/test'
import { dismissCookieBannerIfPresent, stubMapTiles } from './helpers'

test.describe('Flow 1: Public Visitor Explore and Observation Detail', () => {
  test('explores approved Observations on /explore with map, list, and filters, then views detail without signing in', async ({
    page,
  }) => {
    await stubMapTiles(page)

    await page.goto('/explore')
    await dismissCookieBannerIfPresent(page)

    // Map canvas and synced list render for unauthenticated Public Visitors.
    await expect(page.getByTestId('explore-map-canvas')).toBeVisible()
    await expect(page.getByTestId('explore-list')).toBeVisible()

    const listItems = page.getByTestId('explore-list-item')
    const initialCount = await listItems.count()
    expect(initialCount).toBeGreaterThan(0)

    // Filter by Wildlife Category (birds) and confirm list updates.
    await page.getByTestId('filter-category-bird').click()
    await expect(page.getByTestId('explore-list-count')).toBeVisible()
    const birdCount = await listItems.count()
    expect(birdCount).toBeGreaterThan(0)
    expect(birdCount).toBeLessThanOrEqual(initialCount)

    // Filter by date range using the DatePicker popover, then reset all filters.
    await page.getByTestId('filter-date-from').click()
    await expect(page.getByTestId('filter-date-from-popover')).toBeVisible()
    await page.getByTestId('datepicker-today-btn').click()
    await expect(page.getByTestId('filter-clear-btn')).toBeVisible()

    // Reset filters to show all approved Observations again.
    await page.getByTestId('filter-clear-btn').click()
    await expect(listItems).toHaveCount(initialCount)

    // Select an approved Observation from /explore and click through to its detail page without signing in.
    await listItems.first().click()
    await expect(page.getByTestId('explore-selected-summary')).toBeVisible()
    await page
      .getByTestId('explore-selected-summary')
      .locator('a[href^="/observations/"]')
      .first()
      .click()
    await expect(page).toHaveURL(/\/observations\//)
    await expect(page.getByTestId('detail-observed-date')).toBeVisible()
    await expect(page.getByTestId('detail-public-location')).toBeVisible()
    await expect(page.getByTestId('detail-attribution')).toBeVisible()
    await expect(page.getByTestId('detail-license-link')).toBeVisible()

    // Also inspect a Sensitive Record approved detail page to verify the ~5 km grid callout.
    await page.goto('/observations/obs-burauen-003')
    await expect(page.getByTestId('sensitive-record-callout')).toBeVisible()

    // Public privacy invariants on the rendered page:
    // - Date is date-only (no HH:MM timestamp)
    // - No AI Analysis or Exact Location wording/sections exposed to Public Visitors
    const observedDateText = await page.getByTestId('detail-observed-date').innerText()
    expect(observedDateText).not.toMatch(/\d{1,2}:\d{2}/)

    const bodyText = await page.locator('main').innerText()
    expect(bodyText).not.toContain('AI-assisted suggestion')
    expect(bodyText).not.toContain('Exact Location')
    expect(bodyText).not.toContain('mock-contributor')
  })
})
