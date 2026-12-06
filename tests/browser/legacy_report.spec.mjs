// The report, reproduced on the code from BEFORE the focus mode. Not part of the normal run: it needs RUMBOS_SRC_ROOT to
// point at a checkout of the plugin from before this change (for example `git archive main | tar -x -C <dir>`), and it
// ASSERTS THE BUG, so it passes on the old code and fails on the fixed one. It is kept to show how the cause was found.
//   RUMBOS_SRC_ROOT=<dir> pnpm test:browser -g "old code"
import {expect, test} from '@playwright/test';

test.skip(!process.env.RUMBOS_SRC_ROOT, 'needs RUMBOS_SRC_ROOT (a checkout from before the focus mode)');
test.skip(({browserName}) => browserName !== 'chromium', 'a pinch can only be set through DevTools in Chromium');

test('old code: after a pinch zoom the dialog covers only part of the window and the running map shows below it', async({page}) => {
    await page.goto('/harness/host.html');
    await page.waitForLoadState('load');
    await page.waitForFunction(() => window.rumbosHarness?.ready === true);
    await page.evaluate(() => window.rumbosHarness.openActivity(41));

    const measure = () => page.evaluate(() => {
        const root = document.querySelector('.format-rumbos-popup').getBoundingClientRect();
        const frame = document.querySelector('iframe.format-rumbos-frame');
        const rect = frame.getBoundingClientRect();
        const layoutHeight = document.documentElement.clientHeight;
        // The part of the map's frame that is inside the window and below the dialog.
        const shownBelow = Math.max(0, Math.min(rect.bottom, layoutHeight) - Math.max(rect.top, root.bottom));
        return {
            scale: window.visualViewport.scale,
            dialogBottom: Math.round(root.bottom),
            layoutHeight,
            mapDrawn: getComputedStyle(frame).display !== 'none' && frame.checkVisibility(),
            mapPixelsBelowDialog: Math.round(shownBelow),
            mapFrames: frame.contentWindow.__frames,
        };
    });

    const normal = await measure();
    expect(normal.dialogBottom, 'at normal scale the dialog covers the window').toBeGreaterThanOrEqual(normal.layoutHeight - 1);

    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 2});
    await page.waitForFunction(() => window.visualViewport.scale > 1.9);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    const zoomed = await measure();
    console.log(`old code at 2x: ${JSON.stringify(zoomed)}`);
    // The dialog was sized to the visual viewport, which at 2x is half the window: it stops half way down.
    expect(zoomed.dialogBottom).toBeLessThan(zoomed.layoutHeight - 100);
    // Below it, the map is still laid out and drawn, and it keeps running.
    expect(zoomed.mapDrawn).toBe(true);
    expect(zoomed.mapPixelsBelowDialog).toBeGreaterThan(100);
    await page.waitForTimeout(200);
    expect((await measure()).mapFrames).toBeGreaterThan(zoomed.mapFrames);
});
