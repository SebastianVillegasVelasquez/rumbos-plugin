// In automatic height the whole map fits the window: a low one makes it narrower, with the same proportions.
import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';

const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');

const area = async(page, {width, height, style = '', wrap = ''}) => {
    await page.setViewportSize({width, height});
    await page.setContent(`<!DOCTYPE html><meta name="viewport" content="width=device-width">
        <style>* { box-sizing: border-box; } body { margin: 0; } ${css}</style>
        <div class="format-rumbos-container" data-heightmode="auto" style="${style}">
        <div class="format-rumbos-frame-wrap ${wrap}"><iframe class="format-rumbos-frame"></iframe></div></div>`);
    return page.locator('.format-rumbos-frame-wrap').boundingBox();
};

// Before the app reports its proportions, and after, as the host sets them for a container of 1377 px.
for (const [name, style, ratio] of [
    ['reserved box', '', 16 / 9],
    ['reported level', '--format-rumbos-ratio: 1.5; --format-rumbos-auto-height: 918px', 1.5],
]) {
    test(`${name}: a low window shows the map whole and centred`, async({page}) => {
        const box = await area(page, {width: 1377, height: 679, style});
        expect(box.height).toBeCloseTo(679 - 80, 0);
        expect(box.width / box.height).toBeCloseTo(ratio, 1);
        expect(box.x).toBeCloseTo((1377 - box.width) / 2, 0);
    });
}

test('a tall window keeps the full width', async({page}) => {
    const box = await area(page, {width: 1377, height: 1100});
    expect(box.width).toBe(1377);
    expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
});

test('a very low window stops at the minimum', async({page}) => {
    const box = await area(page, {width: 1377, height: 300});
    expect(box.height).toBeCloseTo(360, 0);
});

test('a small screen and full screen keep the whole width', async({page}) => {
    expect((await area(page, {width: 390, height: 740})).width).toBe(390);
    const full = await area(page, {width: 1377, height: 679, wrap: 'format-rumbos-fullscreen'});
    expect([full.width, full.height]).toEqual([1377, 679]);
});
