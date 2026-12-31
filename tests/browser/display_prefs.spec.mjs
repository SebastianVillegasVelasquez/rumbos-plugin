import {expect, test} from '@playwright/test';
import {readFileSync} from 'node:fs';

const source = readFileSync(new URL('../../amd/src/display_prefs.js', import.meta.url), 'utf8')
    .replaceAll('export const', 'const');

test('an open page that carries the theme follows the changes too', async({page}) => {
    await page.setContent(`<button id="pctur-btn-contrast"></button>
        <iframe srcdoc="<button id='pctur-btn-contrast'></button><p>activity</p>"></iframe>`);
    await page.addScriptTag({content: `${source}
        createDisplayPrefs({doc: document, onChange: () => {}});`});
    const activity = page.frameLocator('iframe');
    await expect(activity.locator('p')).toHaveText('activity');
    await page.evaluate(() => {
        document.documentElement.style.fontSize = '120%';
        document.body.classList.add('pctur-contrast-mode');
    });
    await expect(activity.locator('html')).toHaveAttribute('style', /font-size: 120%/);
    await expect(activity.locator('body')).toHaveClass(/pctur-contrast-mode/);
});

test('a SCORM package is left to the theme, which already scales it', async({page}) => {
    await page.route('**/mod/scorm/player.php', (route) => route.fulfill({contentType: 'text/html', body: '<p>package</p>'}));
    await page.goto('/harness/activity.html');
    await page.evaluate(() => {
        document.body.innerHTML = '<button id="pctur-btn-contrast"></button><iframe src="/mod/scorm/player.php"></iframe>';
        document.documentElement.style.fontSize = '120%';
    });
    const packagePage = page.frameLocator('iframe');
    await expect(packagePage.locator('p')).toHaveText('package');
    await page.addScriptTag({content: `${source}
        createDisplayPrefs({doc: document, onChange: () => {}});`});
    await expect(packagePage.locator('html')).toHaveCSS('zoom', '1');
});

test('the theme menu reaches nested activity frames and follows its changes', async ({page}) => {
    await page.setContent(`<button id="pctur-btn-contrast"></button>
        <iframe srcdoc="<p>activity</p><iframe srcdoc='<p>package</p>'></iframe>"></iframe>`);
    await page.addScriptTag({content: `${source}
        window.sent = [];
        document.getElementById('pctur-btn-contrast').onclick = () => document.body.classList.toggle('pctur-contrast-mode');
        window.prefs = createDisplayPrefs({doc: document, onChange: (p) => window.sent.push(p)});`});

    const activity = page.frameLocator('iframe');
    const inner = activity.frameLocator('iframe').locator('p');
    await expect(inner).toHaveText('package');
    await page.evaluate(() => {
        document.documentElement.style.fontSize = '110%';
        window.prefs.press('contrast');
    });

    await expect(inner).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await expect(activity.locator('html')).toHaveCSS('zoom', '1.1');
    await expect(inner).toHaveCSS('color', 'rgb(255, 255, 255)');
    expect(await page.evaluate(() => window.sent.at(-1))).toEqual({fontScale: 1.1, contrast: true});

    await page.evaluate(() => window.prefs.press('contrast'));
    await expect(inner).not.toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
