// The exit of the full screen mode floats over the app's top-right corner: the app takes the whole height.
import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';

const css = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');
const template = readFileSync(new URL('../../templates/embed.mustache', import.meta.url), 'utf8');
const button = template.match(/<button type="button"\s+class="format-rumbos-exit"[\s\S]*?<\/button>/)[0]
    .replace(/\{\{#str\}\} exitfullscreen, format_rumbos \{\{\/str\}\}/g, 'Salir del modo de pantalla completa')
    .replace(/\s+hidden>/, '>');

for (const [width, height] of [[360, 640], [1536, 560], [1920, 1080]]) {
    test(`the exit floats in the corner and the app fills the window at ${width}x${height}`, async({page}) => {
        await page.setViewportSize({width, height});
        await page.setContent(`<!DOCTYPE html><meta name="viewport" content="width=device-width"><style>${css}</style><div class="format-rumbos-container">
            <div class="format-rumbos-frame-wrap format-rumbos-fullscreen">${button}
            <iframe class="format-rumbos-frame"></iframe></div></div>`);
        const exit = page.getByRole('button', {name: 'Salir del modo de pantalla completa'});
        expect(await exit.boundingBox()).toEqual({x: width - 52, y: 8, width: 44, height: 44});
        expect(await page.locator('iframe').boundingBox()).toEqual({x: 0, y: 0, width, height});
        // Over the frame, not under it.
        await exit.click({trial: true});
    });
}
