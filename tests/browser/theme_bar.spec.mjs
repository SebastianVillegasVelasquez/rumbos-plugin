// The site has one accessibility bar: over a layer that covers the page (full screen, an activity, the tutor) it is the
// theme's own bar that shows, moved there with its listeners (amd/src/accessibility_bar.js).
import {expect, test} from '@playwright/test';

/** Adds a bar as the theme draws it to the harness page, and the module. */
const setUp = async(page) => {
    await page.goto('/harness/host.html');
    await page.waitForFunction(() => window.rumbosHarness?.ready);
    await page.evaluate(async() => {
        document.querySelector('main').insertAdjacentHTML('afterbegin', `
            <aside id="pctur-acc-bar" aria-label="Herramientas" style="position: fixed !important; right: 0 !important;
                top: 50% !important; transform: translateY(-50%) !important; z-index: 1065 !important; padding: 6px 4px !important;
                display: flex !important; flex-direction: column !important; background: #004884 !important">
            <button id="pctur-btn-contrast" style="width: 38px !important; height: 38px !important; display: flex !important">C</button>
            </aside>`);
        window.presses = 0;
        document.getElementById('pctur-btn-contrast').addEventListener('click', () => window.presses++);
        const {createAccessibilityBar} = await import('/amd/src/accessibility_bar.js');
        window.bar = createAccessibilityBar(document);
    });
};

const openActivity = (page) => page.evaluate(() => {
    window.rumbosHarness.openActivity(7);
    window.bar.showIn(window.rumbosHarness.popup.root);
});

test('on a phone the bar folds over an activity, works there and goes back to its place', async({page}) => {
    await setUp(page);
    const contrast = page.locator('#pctur-btn-contrast');
    await expect(contrast).toBeVisible();
    await openActivity(page);
    await expect(contrast).toBeHidden();
    const handle = page.getByRole('button', {name: 'Herramientas'});
    await expect(handle).toHaveAttribute('aria-expanded', 'false');
    const box = await handle.boundingBox();
    expect(Math.round(box.x + box.width)).toBe(await page.evaluate(() => window.innerWidth));
    await handle.click();
    await contrast.click();
    expect(await page.evaluate(() => window.presses)).toBe(1);

    await page.evaluate(() => {
        window.rumbosHarness.popup.close();
        window.bar.showIn(null);
    });
    await expect(page.locator('main > #pctur-acc-bar:first-child')).toBeVisible();
    await expect(page.locator('.format-rumbos-bar-handle')).toHaveCount(0);
    await contrast.click();
    expect(await page.evaluate(() => window.presses)).toBe(2);
});

test('on a wide screen the bar stays unfolded and in the tab order of the dialog', async({page, browserName}) => {
    await page.setViewportSize({width: 1280, height: 720});
    await setUp(page);
    await openActivity(page);
    await expect(page.locator('#pctur-btn-contrast')).toBeVisible();
    await expect(page.locator('.format-rumbos-bar-handle')).toBeHidden();
    // WebKit reaches buttons with Tab only when the system setting says so.
    if (browserName === 'chromium') {
        await page.getByRole('button', {name: 'Close'}).focus();
        await page.keyboard.press('Tab');
        await expect(page.locator('#pctur-btn-contrast')).toBeFocused();
    }
});
