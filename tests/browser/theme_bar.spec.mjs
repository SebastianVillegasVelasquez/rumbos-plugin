// In full screen the app shows the accessibility buttons itself: the site theme's bar steps aside, and still takes the
// presses the host passes on to its buttons (amd/src/display_prefs.js).
import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';

const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');

test('the theme bar is hidden only in full screen, and its buttons keep working', async({page}) => {
    // As the theme draws it: known by its id, with an inline display no style sheet can change.
    await page.setContent(`<!DOCTYPE html><style>${css}</style>
        <aside id="pctur-acc-bar" style="display: flex !important; position: fixed; right: 0">
        <button id="pctur-btn-contrast" onclick="this.dataset.pressed = 'yes'">Contraste</button></aside>`);
    const bar = page.locator('#pctur-acc-bar');
    await expect(bar).toBeVisible();
    await page.evaluate(() => document.body.classList.add('format-rumbos-fullscreen-open'));
    await expect(bar).toBeHidden();
    await expect(page.locator('#pctur-btn-contrast')).toBeHidden();
    await page.evaluate(() => document.getElementById('pctur-btn-contrast').click());
    await expect(page.locator('#pctur-btn-contrast')).toHaveAttribute('data-pressed', 'yes');
});
