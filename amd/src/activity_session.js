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
 * Which activity is open in the overlay, and the one place that tells the app it closed (contract v5.12).
 *
 * The host keeps ONE record of "an activity is open": the course module id it was opened with. Every way out of
 * the overlay (the Back button, Escape, a SCORM exit, the package leaving for the course page) ends in the same
 * close, which takes the id out of the record. Taking it out can happen once, so the app is told once, and with the
 * id the activity was opened with, whoever closed it.
 *
 * Nothing here touches the DOM, so it can be unit tested with plain Node (see tests/js).
 *
 * @module     format_rumbos/activity_session
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/** How long the close waits for the refreshed state before it tells the app anyway (ms). */
export const REFRESH_WAIT_MS = 5000;

/**
 * The record of the activity that is open.
 *
 * @returns {{cmid: ?number, isOpen: boolean, begin: Function, end: Function}}
 */
export const createActivitySession = () => {
    let current = null;
    return {
        /** @returns {?number} The course module id that is open, or null. */
        get cmid() {
            return current;
        },
        /** @returns {boolean} */
        get isOpen() {
            return current !== null;
        },
        /**
         * An activity opened. Only one can be open: a second begin changes nothing and says so.
         *
         * @param {number} cmid
         * @returns {boolean} Whether this call recorded it.
         */
        begin(cmid) {
            if (current !== null || !Number.isInteger(cmid) || cmid <= 0) {
                return false;
            }
            current = cmid;
            return true;
        },
        /**
         * The activity closed. The id comes out once; any later call, from another way out, gets null.
         *
         * @returns {?number}
         */
        end() {
            const cmid = current;
            current = null;
            return cmid;
        },
    };
};

/**
 * Waits for a promise, but never longer than a limit, and never fails: what the caller wants is to go on.
 *
 * @param {Promise} promise
 * @param {number} ms
 * @param {Object} [timers]
 * @param {Function} [timers.setTimer] setTimeout.
 * @param {Function} [timers.clearTimer] clearTimeout.
 * @returns {Promise<{ok: boolean, value: *, reason: string}>} reason is "timeout" or "error" when ok is false.
 */
export const settleWithin = (promise, ms, {
    setTimer = (callback, wait) => setTimeout(callback, wait),
    clearTimer = (id) => clearTimeout(id),
} = {}) => new Promise((resolve) => {
    const timer = setTimer(() => resolve({ok: false, value: undefined, reason: 'timeout'}), ms);
    Promise.resolve(promise)
        .then((value) => {
            clearTimer(timer);
            resolve({ok: true, value, reason: ''});
            return null;
        })
        .catch((error) => {
            clearTimer(timer);
            resolve({ok: false, value: error, reason: 'error'});
        });
});

/**
 * What happens after the overlay of an activity closed: the refreshed state, then the end of the overlay, then the
 * message that the activity closed. The last one is sent whatever happens to the first: a slow or failed read of the
 * state must not leave the app waiting for ever.
 *
 * @param {Object} params
 * @param {?number} params.cmid What session.end() gave; null when no activity was recorded, and then nothing is sent.
 * @param {Function} params.refresh Returns a promise of the refreshed state.
 * @param {Function} params.onState Gets the refreshed state when it came in time.
 * @param {Function} params.overlayClosed Tells the app the overlay is gone (skipped when stillCurrent says no).
 * @param {Function} params.stillCurrent Whether no other overlay opened meanwhile.
 * @param {Function} params.activityClosed Gets the cmid, to tell the app.
 * @param {Function} [params.settled] Called last, whatever happened before (the host brings the map back there).
 * @param {Function} params.log Gets a short text when the refresh did not come in time.
 * @param {number} [params.waitMs] The most to wait for the refresh.
 * @param {Object} [params.timers] See settleWithin.
 * @returns {Promise}
 */
export const finishActivityClose = async({
    cmid, refresh, onState, overlayClosed, stillCurrent, activityClosed, log, settled = () => undefined, waitMs = REFRESH_WAIT_MS,
    timers,
}) => {
    let refreshed;
    try {
        refreshed = await settleWithin(refresh(), waitMs, timers);
    } catch (error) {
        refreshed = {ok: false, value: error, reason: 'error'};
    }
    if (refreshed.ok) {
        try {
            onState(refreshed.value);
        } catch (error) {
            log(`the state after closing could not be used (${error?.message ?? error})`);
        }
    } else {
        log(`the state after closing was not read (${refreshed.reason})`);
    }
    try {
        if (stillCurrent()) {
            overlayClosed();
        }
        if (cmid !== null) {
            activityClosed(cmid);
        }
    } finally {
        settled();
    }
};
