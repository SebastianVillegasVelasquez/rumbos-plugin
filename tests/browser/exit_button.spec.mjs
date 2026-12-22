// The labelled exit of the full screen mode sits in a bar of its own: it never covers the app.
import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';

const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');
const template = readFileSync(new URL('../../templates/embed.mustache', import.meta.url), 'utf8');
const button = template.match(/<button type="button"\s+class="format-rumbos-exit"[\s\S]*?<\/button>/)[0]
    .replace(/\{\{#str\}\} exitfullscreen, format_rumbos \{\{\/str\}\}/g, 'Salir del modo de pantalla completa')
    .replace(/\s+hidden>/, '>');

for (const [width, height] of [[360, 740], [1366, 768]]) {
    test(`the exit button does not overlap the app at ${width}x${height}`, async({page}) => {
        await page.setViewportSize({width, height});
        await page.setContent(`<!DOCTYPE html><meta name="viewport" content="width=device-width"><style>${css}</style><div class="format-rumbos-container">
            <div class="format-rumbos-frame-wrap format-rumbos-fullscreen">${button}
            <iframe class="format-rumbos-frame"></iframe></div></div>`);
        const exit = page.getByRole('button', {name: 'Salir del modo de pantalla completa'});
        await expect(exit).toContainText('Salir del modo de pantalla completa');
        const bar = await exit.boundingBox();
        const frame = await page.locator('iframe').boundingBox();
        expect(bar.height).toBeGreaterThanOrEqual(44);
        expect(bar.x + bar.width).toBeLessThanOrEqual(width);
        expect(frame.y).toBeGreaterThanOrEqual(bar.y + bar.height);
        expect(frame.y + frame.height).toBeLessThanOrEqual(height);
        expect(frame.width).toBe(width);
    });
}
