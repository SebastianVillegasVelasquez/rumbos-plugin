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
 * Keeps the site theme's accessibility bar in reach: one bar for the whole site, also over the full screen map, an
 * activity and the tutor. Those layers cover the page, so the bar itself is moved into the one on top and goes back to
 * its place afterwards. Its buttons keep the theme's own listeners.
 *
 * On a phone it folds into a handle at the edge while it is over a layer (styles.css), where it would cover the content.
 *
 * @module     format_rumbos/accessibility_bar
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

const BAR_ID = 'pctur-acc-bar';
const FOLDED = 'data-rumbos-folded';

/**
 * The handle that unfolds the bar on a phone.
 *
 * @param {HTMLElement} bar The theme's bar.
 * @returns {{element: HTMLButtonElement, fold: Function}}
 */
const createHandle = (bar) => {
    const element = bar.ownerDocument.createElement('button');
    element.type = 'button';
    element.className = 'format-rumbos-bar-handle';
    element.setAttribute('aria-controls', bar.id);
    element.setAttribute('aria-label', bar.getAttribute('aria-label') ?? '');

    const fold = (folded) => {
        bar.toggleAttribute(FOLDED, folded);
        element.setAttribute('aria-expanded', String(!folded));
    };
    element.addEventListener('click', () => fold(!bar.hasAttribute(FOLDED)));
    return {element, fold};
};

/**
 * @param {Document} doc The course page.
 * @returns {?{showIn: Function}} Null when the theme has no such bar.
 */
export const createAccessibilityBar = (doc) => {
    const bar = doc.getElementById(BAR_ID);
    if (!bar) {
        return null;
    }
    const home = doc.createComment('accessibility bar');
    const handle = createHandle(bar);
    let current = null;

    return {
        /**
         * Shows the bar in a layer, or back in its place in the page.
         *
         * @param {?HTMLElement} layer The layer on top, or null for the page.
         */
        showIn(layer) {
            if (layer === current) {
                return;
            }
            const focused = bar.contains(doc.activeElement) ? doc.activeElement : null;
            if (!current) {
                bar.before(home);
            }
            current = layer;
            if (layer) {
                handle.fold(true);
                bar.prepend(handle.element);
                // Next to the close button, between the two ends that keep the focus in a dialog.
                const close = layer.querySelector(':scope > .format-rumbos-overlay-close');
                if (close) {
                    close.after(bar);
                } else {
                    layer.append(bar);
                }
            } else {
                handle.element.remove();
                bar.removeAttribute(FOLDED);
                home.replaceWith(bar);
            }
            // A dialog makes what is around it inert, and the bar may have been there.
            bar.inert = false;
            focused?.focus({preventScroll: true});
        },
    };
};
