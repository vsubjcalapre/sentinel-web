import { expect, test } from '@playwright/test'

test.describe('Flow 2: Public Visitor Compliance Routes and Cookie Consent', () => {
  test('reads all four compliance pages and manages Cookie Consent with persistence', async ({
    page,
  }) => {
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Privacy Notice/i)
    await expect(page.locator('main')).toContainText('1.1')
    await expect(page.locator('main')).toContainText('December 17, 2026')
    await expect(page.locator('main')).toContainText('privacy@makersphere.ph')

    // Cookie notice appears on first visit before a choice is saved.
    await expect(page.getByTestId('cookie-notice')).toBeVisible()

    await page.goto('/terms')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Terms of Use/i)
    await expect(page.locator('main')).toContainText('CC BY-NC 4.0')

    await page.goto('/data-deletion')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Data Deletion/i)
    await expect(page.getByTestId('deletion-mailto-btn')).toBeVisible()
    await expect(page.getByTestId('deletion-template-text')).toBeVisible()

    await page.goto('/cookies')
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Cookie Policy/i)
    await expect(page.locator('main')).toContainText('biomap_cookie_consent')

    // Open Cookie Preferences modal from /cookies, toggle Preferences on, and save.
    await page.getByTestId('cookies-page-manage-btn').click()
    await expect(page.getByTestId('cookie-modal')).toBeVisible()
    await page.getByTestId('modal-preferences-toggle').click()
    await page.getByTestId('modal-save-preferences').click()
    await expect(page.getByTestId('cookie-modal')).toBeHidden()
    await expect(page.getByTestId('cookie-notice')).toBeHidden()

    // Confirm localStorage recorded biomap_cookie_consent and persists across reload.
    const storedBeforeReload = await page.evaluate(() =>
      window.localStorage.getItem('biomap_cookie_consent'),
    )
    expect(storedBeforeReload).toBeTruthy()
    const parsed = JSON.parse(storedBeforeReload!)
    expect(parsed.necessary).toBe(true)
    expect(parsed.preferences).toBe(true)

    await page.reload()
    await expect(page.getByTestId('cookie-notice')).toBeHidden()
  })
})
