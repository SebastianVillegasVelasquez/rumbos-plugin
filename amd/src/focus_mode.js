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
 * The focus mode of the host (contract v5.13): while an activity is open, the Rumbos map is not on the screen.
 *
 * Covering the map is not enough. A layer that covers it can stop covering it (a pinch zoom changes the visible
 * viewport, a keyboard or the address bar resizes it), and under the layer the map keeps listening and drawing.
 * So the host takes the map's frame out of the layout and makes it inert, and tells the app to stop what it runs.
 *
 * This file is the decision, and only the decision: one place that says whether "the map is allowed". It has no
 * DOM, so it is tested with plain Node (tests/js). What each effect does to the page is in focus.js.
 *
 * Phases:
 *  - map: no activity is open; the map is shown.
 *  - activity: an activity is open; the map is out of the layout and suspended.
 *  - closing: the activity is closed but the host is still finishing (reading the state); the map stays out of the
 *    layout until settle(), so it is never shown half way and never shown stale and running.
 *
 * @module     format_rumbos/focus_mode
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

export const PHASE = Object.freeze({MAP: 'map', ACTIVITY: 'activity', CLOSING: 'closing'});

/** Every way out of an activity. Each ends in the same exit, which takes effect once. */
export const EXIT_REASONS = Object.freeze(['close', 'back', 'finish', 'pagehide', 'visibility', 'loadfail', 'watchdog']);

export const EFFECT = Object.freeze({
    SAVE_VIEW: 'save-view',
    HIDE_MAP: 'hide-map',
    SUSPEND: 'suspend',
    PUSH_HISTORY: 'push-history',
    POP_HISTORY: 'pop-history',
    SHOW_MAP: 'show-map',
    RESTORE_VIEW: 'restore-view',
    RESUME: 'resume',
});

/**
 * @returns {{phase: string, mapAllowed: boolean, cmid: ?number, suspended: boolean, historyPushed: boolean,
 *     open: Function, exit: Function, settle: Function, historyConsumed: Function}}
 */
export const createFocusMachine = () => {
    let phase = PHASE.MAP;
    let cmid = null;
    let suspended = false;
    let historyPushed = false;

    const refused = () => ({ok: false, effects: []});
    const restored = () => {
        phase = PHASE.MAP;
        cmid = null;
        suspended = false;
        return [EFFECT.SHOW_MAP, EFFECT.RESTORE_VIEW, EFFECT.RESUME];
    };

    return {
        /** @returns {string} One of PHASE. */
        get phase() {
            return phase;
        },
        /**
         * The single guard: whether anything may show the map. True only when no activity is open or closing.
         *
         * @returns {boolean}
         */
        get mapAllowed() {
            return phase === PHASE.MAP;
        },
        /** @returns {?number} The activity that is open, or null. */
        get cmid() {
            return cmid;
        },
        /** @returns {boolean} Whether the app was told to suspend and has not been told to resume. */
        get suspended() {
            return suspended;
        },
        /** @returns {boolean} Whether the history entry the host pushed for the open activity is still there. */
        get historyPushed() {
            return historyPushed;
        },

        /**
         * An activity opens. A second open while one is open is refused. An open while the host is still closing the
         * last one is allowed: the app is already suspended and stays so, and the pending settle no longer applies.
         *
         * @param {number} id The course module id.
         * @returns {{ok: boolean, effects: string[]}}
         */
        open(id) {
            if (!Number.isInteger(id) || id <= 0 || phase === PHASE.ACTIVITY) {
                return refused();
            }
            const fromMap = phase === PHASE.MAP;
            phase = PHASE.ACTIVITY;
            cmid = id;
            historyPushed = true;
            suspended = true;
            return {
                ok: true,
                effects: fromMap
                    ? [EFFECT.SAVE_VIEW, EFFECT.HIDE_MAP, EFFECT.SUSPEND, EFFECT.PUSH_HISTORY]
                    : [EFFECT.HIDE_MAP, EFFECT.PUSH_HISTORY],
            };
        },

        /**
         * The activity is left, whatever the way. Only the first exit of an open does anything.
         *
         * "back" means the browser already took the history entry off; "pagehide" means the page is going away, so
         * nothing is left to wait for and the map is restored at once. Every other reason takes the entry off.
         *
         * @param {string} reason One of EXIT_REASONS.
         * @returns {{ok: boolean, cmid: ?number, effects: string[]}}
         */
        exit(reason) {
            if (!EXIT_REASONS.includes(reason) || phase !== PHASE.ACTIVITY) {
                return {...refused(), cmid: null};
            }
            const was = cmid;
            const takeOffEntry = historyPushed && reason !== 'back' && reason !== 'pagehide';
            historyPushed = false;
            if (reason === 'pagehide') {
                return {ok: true, cmid: was, effects: restored()};
            }
            phase = PHASE.CLOSING;
            cmid = null;
            return {ok: true, cmid: was, effects: takeOffEntry ? [EFFECT.POP_HISTORY] : []};
        },

        /**
         * The host finished closing: the map comes back and the app is told to resume. Does nothing when another
         * activity opened meanwhile, and does nothing twice.
         *
         * @returns {{ok: boolean, effects: string[]}}
         */
        settle() {
            if (phase !== PHASE.CLOSING) {
                return refused();
            }
            return {ok: true, effects: restored()};
        },

        /**
         * The browser took the host's history entry off by itself (Back): it must not be taken off again.
         */
        historyConsumed() {
            historyPushed = false;
        },
    };
};
