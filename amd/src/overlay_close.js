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
 * The close control the activity popup and the tutor overlay share: a small X over the corner of the content.
 *
 * The overlays have no bar and no title, so the content has the whole window. This is the only control they draw.
 * It is a real button with an accessible name; the drawing is small, the touch area is not (see styles.css).
 *
 * @module     format_rumbos/overlay_close
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Builds the close button.
 *
 * @param {Object} params
 * @param {string} params.label Accessible name and tooltip ("Close").
 * @param {string} params.action Value of its data-action attribute.
 * @param {Function} params.onClick
 * @returns {HTMLButtonElement}
 */
export const createCloseButton = ({label, action, onClick}) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'format-rumbos-overlay-close';
    button.dataset.action = action;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', onClick);

    const disc = document.createElement('span');
    disc.className = 'format-rumbos-overlay-close-disc';
    disc.setAttribute('aria-hidden', 'true');
    const icon = document.createElementNS(SVG_NS, 'svg');
    icon.setAttribute('width', '14');
    icon.setAttribute('height', '14');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '3');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M5 5l14 14M19 5L5 19');
    icon.append(path);
    disc.append(icon);
    button.append(disc);
    return button;
};
