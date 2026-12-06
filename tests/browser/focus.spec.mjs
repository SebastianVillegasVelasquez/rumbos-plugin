// Browser tests of the focus mode (contract v5.13): the map is out of the layout while an activity is open, whatever
// the viewport does, and it is back and unchanged after every way out. Run with `pnpm test:browser`.
//
// The page is a stand-in for a Moodle course page (tests/browser/harness) that uses the plugin's real styles.css,
// popup.js, focus.js, focus_mode.js and protocol.js. Pinch zoom can be set in Chromium only (a DevTools command);
// WebKit has no way to do it from a test, so the pinch tests run on Chromium and on a real iPhone (docs/MANUAL-TESTS.md).
import {expect, test} from '@playwright/test';

const HOST = '/harness/host.html';

const ready = async(page, query = '') => {
    await page.goto(`${HOST}${query}`);
    await page.waitForLoadState('load');
    await page.waitForFunction(() => window.rumbosHarness?.ready === true);
    await page.waitForFunction(() => document.querySelector('iframe.format-rumbos-frame').contentWindow.__log !== undefined);
};

const open = (page, url) => page.evaluate((target) => window.rumbosHarness.openActivity(41, target), url);

/** Everything the tests look at on the map's frame and its app. */
const snapshot = (page) => page.evaluate(() => {
    const frame = document.querySelector('iframe.format-rumbos-frame');
    const app = frame.contentWindow;
    return {
        display: getComputedStyle(frame).display,
        rects: frame.getClientRects().length,
        box: JSON.stringify(frame.getBoundingClientRect()),
        visible: frame.checkVisibility ? frame.checkVisibility() : null,
        inert: frame.inert,
        ariaHidden: frame.getAttribute('aria-hidden'),
        focusAttribute: frame.getAttribute('data-rumbos-focus'),
        token: app.__token,
        view: JSON.stringify(app.__view),
        suspended: app.__suspended,
        log: [...app.__log],
        frames: app.__frames,
        scrollY: window.scrollY,
        marker: window.history.state?.rumbosActivity ?? null,
        phase: window.rumbosHarness.focus.phase,
        mapAllowed: window.rumbosHarness.focus.mapAllowed,
    };
});

/** The points of the layout viewport where something other than the activity dialog would be hit. */
const uncovered = (page) => page.evaluate(() => {
    const root = document.querySelector('.format-rumbos-popup');
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const bad = [];
    for (let y = 0; y < height; y += Math.max(6, Math.floor(height / 40))) {
        for (let x = 0; x < width; x += Math.max(6, Math.floor(width / 20))) {
            const element = document.elementFromPoint(x, y);
            if (!root || !element || !root.contains(element)) {
                bad.push([x, y, element ? element.tagName : null]);
            }
        }
    }
    return bad;
});

const popupBox = (page) => page.evaluate(() => {
    const rect = document.querySelector('.format-rumbos-popup').getBoundingClientRect();
    return {top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, layoutHeight: document.documentElement.clientHeight,
        layoutWidth: document.documentElement.clientWidth};
});

/** Whether the map's frame is in the accessibility tree (Chromium only: null elsewhere, where the layout checks stand in). */
const mapInAccessibilityTree = async(page, browserName) => {
    if (browserName !== 'chromium') {
        return null;
    }
    const session = await page.context().newCDPSession(page);
    await session.send('Accessibility.enable');
    const {nodes} = await session.send('Accessibility.getFullAXTree');
    return nodes.some((node) => !node.ignored && node.name?.value === 'Rumbos map');
};

/** Two frames: the dialog follows the viewport on the viewport's resize event, a frame after the resize itself. */
const settled = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const pinch = async(page, scale) => {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: scale});
    await page.waitForFunction((wanted) => Math.abs(window.visualViewport.scale - wanted) < 0.05, scale);
    // Let the viewport listeners run.
    await settled(page);
};

/** The map is allowed again and the app has received the resume (a message arrives a moment after it is sent). */
const waitRestored = (page, timeout = 10000) => page.waitForFunction(() => {
    const app = document.querySelector('iframe.format-rumbos-frame').contentWindow;
    return window.rumbosHarness.focus.mapAllowed === true && app.__suspended === false;
}, null, {timeout});

const expectOutOfLayout = (state) => {
    expect(state.display).toBe('none');
    expect(state.rects).toBe(0);
    expect(state.visible).toBe(false);
    expect(state.inert).toBe(true);
    expect(state.ariaHidden).toBe('true');
    expect(state.mapAllowed).toBe(false);
};

/** The map is back, the same one (not reloaded), with its view, and the app was resumed once. */
const expectRestored = (state, before, {marker = true} = {}) => {
    expect(state.display).not.toBe('none');
    expect(state.rects).toBeGreaterThan(0);
    expect(state.inert).toBe(false);
    expect(state.ariaHidden).toBeNull();
    expect(state.focusAttribute).toBeNull();
    expect(state.mapAllowed).toBe(true);
    expect(state.token, 'the app was not reloaded').toBe(before.token);
    expect(state.view, 'the view (position, zoom, selection) is the same').toBe(before.view);
    expect(state.suspended).toBe(false);
    expect(state.log.filter((type) => type === 'rumbos:host-suspend')).toHaveLength(1);
    expect(state.log.filter((type) => type === 'rumbos:host-resume')).toHaveLength(1);
    if (marker) {
        expect(state.marker, 'the host left no history entry of its own behind').toBeNull();
    }
    expect(state.scrollY, 'the page is where it was').toBe(before.scrollY);
};

test.describe('while an activity is open', () => {
    test.beforeEach(async({page}) => ready(page));

    test('the map is on the screen and running before', async({page, browserName}) => {
        const state = await snapshot(page);
        expect(state.display).not.toBe('none');
        expect(state.mapAllowed).toBe(true);
        await page.waitForTimeout(150);
        expect((await snapshot(page)).frames).toBeGreaterThan(state.frames);
        expect(await mapInAccessibilityTree(page, browserName)).not.toBe(false);
    });

    test('the map is out of the layout, inert, hidden from assistive technology and told to suspend', async({page, browserName}) => {
        await open(page);
        await page.waitForFunction(() => document.querySelector('iframe.format-rumbos-frame').contentWindow.__suspended === true);
        const state = await snapshot(page);
        expectOutOfLayout(state);
        expect(state.log).toEqual(['rumbos:host-overlay', 'rumbos:host-suspend']);
        expect(await mapInAccessibilityTree(page, browserName)).not.toBe(true);
        const frames = state.frames;
        await page.waitForTimeout(250);
        expect((await snapshot(page)).frames, 'the render loop stopped').toBe(frames);
    });

    test('the dialog is opaque, fixed, as tall as the window, contains overscroll and the page does not scroll', async({page}) => {
        await open(page);
        const style = await page.evaluate(() => {
            const root = document.querySelector('.format-rumbos-popup');
            const computed = getComputedStyle(root);
            return {position: computed.position, background: computed.backgroundColor, overscroll: computed.overscrollBehaviorY,
                bodyOverflow: getComputedStyle(document.body).overflow, viewportMeta: document.querySelector('meta[name=viewport]').content};
        });
        expect(style.position).toBe('fixed');
        expect(style.background).toBe('rgb(255, 255, 255)');
        // Older WebKit builds have no overscroll-behavior at all; where it exists it must be "contain".
        if (await page.evaluate(() => CSS.supports('overscroll-behavior', 'contain'))) {
            expect(style.overscroll).toBe('contain');
        }
        expect(style.bodyOverflow).toBe('hidden');
        expect(style.viewportMeta).not.toMatch(/maximum-scale|user-scalable/);
        const box = await popupBox(page);
        expect(box.bottom).toBeGreaterThanOrEqual(box.layoutHeight - 1);
        expect(await uncovered(page)).toEqual([]);
    });

    test('rotation does not let the map show', async({page}) => {
        await open(page);
        const {width, height} = page.viewportSize();
        await page.setViewportSize({width: height, height: width});
        // Right away, before the dialog has followed: the map is already out, so there is nothing to show.
        expectOutOfLayout(await snapshot(page));
        await settled(page);
        expect(await uncovered(page)).toEqual([]);
        await page.setViewportSize({width, height});
        expectOutOfLayout(await snapshot(page));
        await settled(page);
        expect(await uncovered(page)).toEqual([]);
    });

    test('the keyboard resizing the viewport does not let the map show', async({page}) => {
        await open(page);
        const {width, height} = page.viewportSize();
        await page.frameLocator('iframe[name="rumbos-popup"]').locator('#field').focus();
        await page.setViewportSize({width, height: Math.round(height * 0.55)});
        expectOutOfLayout(await snapshot(page));
        await settled(page);
        expect(await uncovered(page)).toEqual([]);
        await page.setViewportSize({width, height});
        expectOutOfLayout(await snapshot(page));
        await settled(page);
        expect(await uncovered(page)).toEqual([]);
    });

    test('the site header stays above the dialog and nothing of the map shows below it', async({page}) => {
        await ready(page, '?header=1');
        await open(page);
        const top = (await popupBox(page)).top;
        expect(top).toBeGreaterThan(0);
        const bad = await uncovered(page);
        expect(bad.filter(([, y]) => y >= top)).toEqual([]);
        expectOutOfLayout(await snapshot(page));
    });

    test('a second open changes nothing: one suspend', async({page}) => {
        await open(page);
        await page.evaluate(() => window.rumbosHarness.openActivity(42));
        await page.waitForTimeout(100);
        const state = await snapshot(page);
        expect(state.log.filter((type) => type === 'rumbos:host-suspend')).toHaveLength(1);
        expectOutOfLayout(state);
    });
});

test.describe('pinch zoom', () => {
    test.skip(({browserName}) => browserName !== 'chromium', 'a pinch can only be set through DevTools in Chromium');
    test.beforeEach(async({page}) => ready(page));

    // The exact report: zoom inside the activity and the Rumbos map must never be visible.
    for (const scale of [1.5, 2, 3, 5]) {
        test(`zooming to ${scale}x inside the activity never shows the map`, async({page}) => {
            await open(page);
            await pinch(page, scale);
            expectOutOfLayout(await snapshot(page));
            const box = await popupBox(page);
            expect(box.bottom, 'the dialog still reaches the bottom of the window').toBeGreaterThanOrEqual(box.layoutHeight - 1);
            expect(box.right).toBeGreaterThanOrEqual(box.layoutWidth - 1);
            expect(await uncovered(page), 'every point of the window is the dialog').toEqual([]);
        });
    }

    test('zoom stays allowed inside the activity: nothing locks the scale', async({page}) => {
        await open(page);
        await pinch(page, 2);
        expect(await page.evaluate(() => window.visualViewport.scale)).toBeGreaterThan(1.9);
    });

    test('back at normal scale the dialog follows the visible viewport again (the keyboard case)', async({page}) => {
        await open(page);
        await pinch(page, 2);
        await pinch(page, 1);
        const value = await page.evaluate(() => document.querySelector('.format-rumbos-popup').style.getPropertyValue('--format-rumbos-popup-height'));
        expect(value).toMatch(/^\d+px$/);
    });
});

test.describe('every way out gives the same map back', () => {
    const exits = [
        ['the close button', async(page) => page.locator('[data-action="rumbos-popup-close"]').click()],
        ['Escape', async(page) => page.keyboard.press('Escape')],
        ['the activity finishing (the package leaving)', async(page) => page.frameLocator('iframe[name="rumbos-popup"]').locator('#finish').click()],
        ['Back (Android Back / the browser button)', async(page) => page.evaluate(() => history.back())],
    ];

    for (const [name, leave] of exits) {
        test(name, async({page}) => {
            await ready(page);
            await page.evaluate(() => window.scrollTo(0, 300));
            const before = await snapshot(page);
            await open(page);
            expectOutOfLayout(await snapshot(page));
            expect((await snapshot(page)).marker).not.toBeNull();
            await leave(page);
            await waitRestored(page);
            const after = await snapshot(page);
            expectRestored(after, before);
            await page.waitForTimeout(150);
            expect((await snapshot(page)).frames, 'the render loop runs again').toBeGreaterThan(after.frames);
            expect(await page.evaluate(() => document.querySelector('.format-rumbos-popup'))).toBeNull();
        });
    }

    test('the page being hidden', async({page}) => {
        await ready(page);
        const before = await snapshot(page);
        await open(page);
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})));
        await waitRestored(page);
        expectRestored(await snapshot(page), before, {marker: false});
    });

    test('returning to the page when the dialog is gone', async({page}) => {
        await ready(page);
        const before = await snapshot(page);
        await open(page);
        // The dialog is lost without the host being told (the state the watchdog exists for).
        await page.evaluate(() => window.rumbosHarness.popup.close());
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await waitRestored(page);
        expectRestored(await snapshot(page), before);
    });

    test('an activity that never loads', async({page}) => {
        await ready(page, '?loadTimeoutMs=400');
        const before = await snapshot(page);
        await open(page, '/harness/hang.html');
        expectOutOfLayout(await snapshot(page));
        await waitRestored(page, 5000);
        expectRestored(await snapshot(page), before);
    });

    test('the watchdog: the map cannot stay out with no activity open', async({page}) => {
        await ready(page, '?watchdogMs=100');
        const before = await snapshot(page);
        await open(page);
        await page.evaluate(() => window.rumbosHarness.popup.close());
        await waitRestored(page, 5000);
        expectRestored(await snapshot(page), before);
    });

    test('the watchdog: a close that never finishes', async({page}) => {
        await ready(page, '?closingLimitMs=300&watchdogMs=100');
        const before = await snapshot(page);
        // The refreshed state never comes: the close is still "finishing" when the limit passes.
        await page.evaluate(() => window.rumbosHarness.setRefreshMs(60000));
        await open(page);
        await page.locator('[data-action="rumbos-popup-close"]').click();
        await waitRestored(page, 5000);
        expectRestored(await snapshot(page), before);
    });

    test('open while the last close is still finishing: the map never flashes and the app resumes once', async({page}) => {
        await ready(page);
        const before = await snapshot(page);
        await page.evaluate(() => window.rumbosHarness.setRefreshMs(300));
        await open(page);
        await page.locator('[data-action="rumbos-popup-close"]').click();
        // Still closing: the map is out.
        expect((await snapshot(page)).phase).toBe('closing');
        expectOutOfLayout(await snapshot(page));
        await page.evaluate(() => window.rumbosHarness.openActivity(42));
        await page.waitForTimeout(500);
        // The old close finished meanwhile; it must not have brought the map back over the new activity.
        expectOutOfLayout(await snapshot(page));
        expect(await uncovered(page)).toEqual([]);
        await page.evaluate(() => window.rumbosHarness.setRefreshMs(20));
        await page.locator('[data-action="rumbos-popup-close"]').click();
        await waitRestored(page);
        expectRestored(await snapshot(page), before);
    });

    test('Back after the activity went through several pages unwinds those first and then closes', async({page}) => {
        await ready(page);
        const before = await snapshot(page);
        await open(page);
        const activity = page.frameLocator('iframe[name="rumbos-popup"]');
        await activity.locator('#next').click();
        await activity.locator('#next2').click();
        for (let attempt = 0; attempt < 6; attempt += 1) {
            if ((await snapshot(page)).mapAllowed) {
                break;
            }
            await page.evaluate(() => history.back());
            await page.waitForTimeout(250);
        }
        expectRestored(await snapshot(page), before);
    });

    test('closing by the button after pages inside the activity keeps the page intact, and a leftover entry never blocks Back later', async({page}) => {
        await ready(page);
        const before = await snapshot(page);
        await open(page);
        const activity = page.frameLocator('iframe[name="rumbos-popup"]');
        await activity.locator('#next').click();
        await page.waitForTimeout(150);
        await page.locator('[data-action="rumbos-popup-close"]').click();
        await waitRestored(page);
        await page.waitForTimeout(1000);
        // The entries of the activity's pages may stay (browsers keep them); nothing else changes.
        expectRestored(await snapshot(page), before, {marker: false});
        expect(page.url()).toContain(HOST);
        // A later activity still closes on Back, even though an old entry carries a mark.
        await open(page);
        for (let attempt = 0; attempt < 8 && !(await snapshot(page)).mapAllowed; attempt += 1) {
            await page.evaluate(() => history.back());
            await page.waitForTimeout(300);
        }
        const after = await snapshot(page);
        expect(after.mapAllowed).toBe(true);
        expect(after.suspended).toBe(false);
        expect(page.url()).toContain(HOST);
        expect(after.token, 'the app was not reloaded').toBe(before.token);
    });
});
