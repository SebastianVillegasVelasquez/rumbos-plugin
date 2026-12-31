// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Shares the site theme's accessibility menu (text size, high contrast) with what the menu cannot reach: the Rumbos
 * app, which is on another origin, and the activity frames. SCORM packages are left to the theme, which reaches them itself.
 *
 * The theme's buttons stay the only place the setting is stored. Without them nothing here does anything.
 *
 * @module     format_rumbos/display_prefs
 * @copyright  2026 Rumbos
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

const CONTRAST_CLASS = 'pctur-contrast-mode';
const STYLE_ID = 'format-rumbos-display-prefs';
const BUTTONS = {
    'contrast': 'pctur-btn-contrast',
    'font-down': 'pctur-btn-font-dec',
    'font-up': 'pctur-btn-font-inc',
};

const CONTRAST_CSS = `
html, body, body *:not(img, video, canvas, iframe, svg, svg *) {
    background-color: #000 !important; background-image: none !important;
    border-color: #fff !important; color: #fff !important; text-shadow: none !important;
}
a, button, [role="button"] { color: #ff0 !important; }
button, [role="button"], input, select, textarea { outline: 1px solid #fff; }
:focus-visible { outline: 3px solid #ff0 !important; }
`;

/**
 * What the theme currently shows.
 *
 * @param {Document} doc The course page.
 * @returns {{fontScale: number, contrast: boolean}}
 */
export const readPrefs = (doc) => {
    const percent = parseFloat(doc.documentElement.style.fontSize);
    const inPercent = doc.documentElement.style.fontSize.endsWith('%') && percent > 0;
    return {fontScale: inPercent ? percent / 100 : 1, contrast: doc.body.classList.contains(CONTRAST_CLASS)};
};

/**
 * Applies the settings to one framed document.
 *
 * @param {Document} doc The framed document.
 * @param {{fontScale: number, contrast: boolean}} prefs The settings.
 * @param {boolean} scale Whether this frame level sets the zoom (nested frames inherit it).
 */
export const styleDocument = (doc, {fontScale, contrast}, scale) => {
    if (!doc.documentElement) {
        return;
    }
    if (doc.getElementById(BUTTONS.contrast)) {
        // A page that carries the theme reads the settings only when it loads: later changes are set as the theme does.
        doc.documentElement.style.fontSize = fontScale === 1 ? '' : `${Math.round(fontScale * 100)}%`;
        doc.body?.classList.toggle(CONTRAST_CLASS, contrast);
        return;
    }
    if (scale) {
        // Zoom, not a root font size: packages often size their text in pixels.
        doc.documentElement.style.zoom = fontScale === 1 ? '' : String(fontScale);
    }
    let style = doc.getElementById(STYLE_ID);
    if (!style && contrast) {
        style = doc.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CONTRAST_CSS;
        (doc.head || doc.documentElement).appendChild(style);
    } else if (style && !contrast) {
        style.remove();
    }
};

/**
 * Follows the theme's menu.
 *
 * @param {Object} options
 * @param {Document} options.doc The course page.
 * @param {Function} options.onChange Called with the settings when they change.
 * @returns {?{current: Function, press: Function}} Null when the theme has no such menu.
 */
export const createDisplayPrefs = ({doc, onChange}) => {
    if (!doc.getElementById(BUTTONS.contrast)) {
        return null;
    }
    const watched = new WeakSet();
    let prefs = readPrefs(doc);

    const walk = (parent, depth) => {
        if (!watched.has(parent)) {
            watched.add(parent);
            // A frame's load does not bubble, but it can be captured: that covers popups and package pages.
            parent.addEventListener('load', (event) => {
                if (event.target?.tagName === 'IFRAME') {
                    walk(parent, depth);
                }
            }, true);
        }
        parent.querySelectorAll('iframe').forEach((frame) => {
            if (frame.src.includes('/mod/scorm/')) {
                return; // The theme's own script reaches the packages, here as in any course: twice would add up.
            }
            let child = null;
            try {
                child = frame.contentDocument;
            } catch (error) {
                return; // Another origin, the Rumbos app among them.
            }
            if (child) {
                styleDocument(child, prefs, depth === 0);
                walk(child, depth + 1);
            }
        });
    };

    const observer = new doc.defaultView.MutationObserver(() => {
        const next = readPrefs(doc);
        if (next.fontScale === prefs.fontScale && next.contrast === prefs.contrast) {
            return;
        }
        prefs = next;
        walk(doc, 0);
        onChange(prefs);
    });
    observer.observe(doc.documentElement, {attributes: true, attributeFilter: ['style']});
    observer.observe(doc.body, {attributes: true, attributeFilter: ['class']});
    walk(doc, 0);

    return {
        current: () => prefs,
        press: (action) => doc.getElementById(BUTTONS[action])?.click(),
    };
};
