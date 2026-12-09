// Browser tests of the overlay's close control: no bar and no title, a small X laid over the content, and the way out
// still works (the exits themselves are covered in focus.spec.mjs). Run with `pnpm test:browser`.
import {expect, test} from '@playwright/test';

const ready = async(page) => {
    await page.goto('/harness/host.html');
    await page.waitForLoadState('load');
    await page.waitForFunction(() => window.rumbosHarness?.ready === true);
    await page.evaluate(() => window.rumbosHarness.openActivity(41, '/harness/activity.html'));
    await page.locator('.format-rumbos-popup').waitFor();
};

test.describe('the activity popup has no bar', () => {
    test('the activity frame takes the whole dialog and the X lies over its corner', async({page}) => {
        await ready(page);
        const boxes = await page.evaluate(() => {
            const rect = (element) => JSON.parse(JSON.stringify(element.getBoundingClientRect()));
            const root = document.querySelector('.format-rumbos-popup');
            const close = root.querySelector('[data-action="rumbos-popup-close"]');
            return {
                root: rect(root),
                frame: rect(root.querySelector('iframe')),
                close: rect(close),
                disc: rect(close.firstElementChild),
                bar: root.querySelector('.format-rumbos-popup-bar'),
                heading: root.querySelector('h2'),
                label: close.getAttribute('aria-label'),
                dialogName: root.getAttribute('aria-label'),
            };
        });
        // Nothing takes height from the activity.
        expect(boxes.frame.top).toBe(boxes.root.top);
        expect(boxes.frame.height).toBe(boxes.root.height);
        expect(boxes.bar).toBeNull();
        expect(boxes.heading).toBeNull();
        // The X is inside the frame's top-right corner, with a touch area of at least 44 px and a small drawing.
        expect(boxes.close.right).toBeLessThanOrEqual(boxes.frame.right);
        expect(boxes.close.top).toBeGreaterThanOrEqual(boxes.frame.top);
        expect(boxes.close.top).toBeLessThan(boxes.frame.top + 8);
        expect(boxes.close.width).toBeGreaterThanOrEqual(44);
        expect(boxes.close.height).toBeGreaterThanOrEqual(44);
        expect(boxes.disc.width).toBeLessThanOrEqual(32);
        // Named for assistive technology; the dialog keeps the activity's name although it draws no title.
        expect(boxes.label).toBe('Close');
        expect(boxes.dialogName).toBe('Activity');
    });

    test('the X is hit where it is drawn, and closes the dialog', async({page}) => {
        await ready(page);
        const point = await page.evaluate(() => {
            const rect = document.querySelector('[data-action="rumbos-popup-close"]').getBoundingClientRect();
            const x = rect.left + rect.width / 2;
            const y = rect.top + rect.height / 2;
            return {x, y, hit: document.elementFromPoint(x, y)?.closest('[data-action="rumbos-popup-close"]') !== null};
        });
        expect(point.hit).toBe(true);
        await page.mouse.click(point.x, point.y);
        await expect(page.locator('.format-rumbos-popup')).toHaveCount(0);
    });

    test('the focus starts on the X, shows a ring from the keyboard, and Escape closes', async({page}) => {
        await ready(page);
        await expect(page.locator('[data-action="rumbos-popup-close"]')).toBeFocused();
        const ring = await page.evaluate(() => getComputedStyle(document.querySelector('.format-rumbos-overlay-close-disc')).boxShadow);
        expect(ring).not.toBe('none');
        await page.keyboard.press('Escape');
        await expect(page.locator('.format-rumbos-popup')).toHaveCount(0);
    });

    test('with reduced motion the X has no transition', async({page}) => {
        await page.emulateMedia({reducedMotion: 'reduce'});
        await ready(page);
        const duration = await page.evaluate(() => getComputedStyle(document.querySelector('.format-rumbos-overlay-close-disc')).transitionDuration);
        expect(duration).toBe('0s');
    });
});
