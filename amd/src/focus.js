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
 * Focus mode on the page: what the decisions of focus_mode.js do to the map's frame, the history and the app.
 *
 * While an activity is open the map's iframe is out of the layout (display: none from styles.css, keyed on the
 * data-rumbos-focus attribute), inert and hidden from assistive technology. It is not removed from the document and
 * not moved, so the app keeps its state and is not reloaded; the page keeps its size, so the scroll position holds.
 * Every way out of the activity ends in exit() and then settle(), and a watchdog makes sure the map cannot stay
 * out with no activity open.
 *
 * Nothing here knows about Moodle, so it is tested in real browsers (tests/browser).
 *
 * @module     format_rumbos/focus
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {createFocusMachine, EFFECT, PHASE} from 'format_rumbos/focus_mode';

/** The attribute that takes the map's frame out of the layout (see styles.css). */
export const FOCUS_ATTRIBUTE = 'data-rumbos-focus';

/**
 * The key of the history entry the host pushes while an activity is open. Its value is a number that is new for each
 * open, so an entry left behind by an earlier activity is never mistaken for the one of the activity that is open.
 */
export const HISTORY_KEY = 'rumbosActivity';

/** The most steps back taken to leave the host's history entry behind (the activity's own pages add entries above it). */
const MAX_UNWIND_STEPS = 40;

/** How long a step back may take to be confirmed before the rest of the entries is left alone. */
const UNWIND_CONFIRM_MS = 800;

/**
 * @param {Object} params
 * @param {HTMLIFrameElement} params.frame The Rumbos app's iframe.
 * @param {Function} params.onSuspend Tells the app to suspend (message host-suspend).
 * @param {Function} params.onResume Tells the app to resume (message host-resume).
 * @param {Function} params.onBack The browser's Back was pressed with an activity open: close it.
 * @param {Function} params.onLoadTimeout The activity did not finish loading in time: close it.
 * @param {Function} params.isOverlayOpen Whether the activity overlay really is open (the watchdog asks).
 * @param {Function} [params.log] Gets a short text for the log.
 * @param {Window} [params.win]
 * @param {Document} [params.doc]
 * @param {number} [params.loadTimeoutMs] How long an activity may take to load.
 * @param {number} [params.watchdogMs] How often the watchdog looks.
 * @param {number} [params.closingLimitMs] The longest the host may take to finish closing.
 * @param {Function} [params.now] Clock in ms.
 * @param {Function} [params.setTimer] setTimeout.
 * @param {Function} [params.clearTimer] clearTimeout.
 * @returns {Object}
 */
export const createFocus = ({
    frame,
    onSuspend,
    onResume,
    onBack,
    onLoadTimeout,
    isOverlayOpen,
    log = () => undefined,
    win = window,
    doc = document,
    loadTimeoutMs = 60000,
    watchdogMs = 1000,
    closingLimitMs = 8000,
    now = () => Date.now(),
    setTimer = (callback, ms) => win.setTimeout(callback, ms),
    clearTimer = (id) => win.clearTimeout(id),
}) => {
    const machine = createFocusMachine();
    let view = {x: 0, y: 0};
    // The view the page had before the dialog opened, when the host saved it first (see prepare()).
    let prepared = null;
    // Steps back are being taken to leave the host's history entry (and the activity's own entries above it).
    let unwinding = false;
    let unwindNext = null;
    let serial = 0;
    let currentSerial = null;
    let watchdog = null;
    let strikes = 0;
    let closingSince = 0;
    let loadTimer = null;

    const clearLoadTimer = () => {
        if (loadTimer !== null) {
            clearTimer(loadTimer);
            loadTimer = null;
        }
    };

    const stateWithoutMarker = () => {
        const rest = {...win.history.state};
        delete rest[HISTORY_KEY];
        return Object.keys(rest).length > 0 ? rest : null;
    };

    /**
     * Takes the host's history entry off, so that an activity closed by any way but Back does not leave a dead entry
     * behind (the next Back would then seem to do nothing). The pages the activity visited added entries above it,
     * and browsers keep those after the frame is gone, so one step back may not be enough: go back until the entry has
     * no mark. It stops at the first entry without it, which is the course page itself.
     *
     * One step at a time, and a step is taken only after the browser confirmed the last one (popstate). Two steps in
     * flight at once could go back past the course page and take the student out of the course, which is worse than
     * a dead entry left behind: when a step is not confirmed in time, the rest is left.
     *
     * @param {number} steps How many steps were taken already.
     */
    const unwind = (steps) => {
        if (win.history.state?.[HISTORY_KEY] === undefined || steps >= MAX_UNWIND_STEPS) {
            unwinding = false;
            unwindNext = null;
            return;
        }
        unwinding = true;
        let timer = null;
        unwindNext = () => {
            if (timer === null) {
                return;
            }
            clearTimer(timer);
            timer = null;
            unwind(steps + 1);
        };
        timer = setTimer(() => {
            timer = null;
            unwinding = false;
            unwindNext = null;
            log('the history entry of the activity could not be taken off: left as it is');
        }, UNWIND_CONFIRM_MS);
        win.history.back();
    };

    const run = (effects) => {
        for (const effect of effects) {
            switch (effect) {
                case EFFECT.SAVE_VIEW:
                    view = prepared ?? {x: win.scrollX, y: win.scrollY};
                    prepared = null;
                    break;
                case EFFECT.HIDE_MAP:
                    frame.setAttribute(FOCUS_ATTRIBUTE, 'activity');
                    frame.setAttribute('aria-hidden', 'true');
                    frame.inert = true;
                    break;
                case EFFECT.SUSPEND:
                    onSuspend();
                    break;
                case EFFECT.PUSH_HISTORY:
                    try {
                        serial += 1;
                        currentSerial = serial;
                        win.history.pushState({...(win.history.state ?? {}), [HISTORY_KEY]: currentSerial}, '');
                    } catch (error) {
                        // No entry to take off later; Back then leaves the page as it would without this mode.
                        machine.historyConsumed();
                        log(`the history entry could not be added (${error?.message ?? error})`);
                    }
                    break;
                case EFFECT.POP_HISTORY:
                    unwind(0);
                    break;
                case EFFECT.SHOW_MAP:
                    frame.removeAttribute(FOCUS_ATTRIBUTE);
                    frame.removeAttribute('aria-hidden');
                    frame.inert = false;
                    break;
                case EFFECT.RESTORE_VIEW:
                    win.scrollTo(view.x, view.y);
                    break;
                case EFFECT.RESUME:
                    onResume();
                    break;
                default:
                    break;
            }
        }
    };

    /**
     * Looks at the state now and again soon, for as long as the map is not allowed.
     */
    const watch = () => {
        if (watchdog !== null || machine.mapAllowed) {
            return;
        }
        watchdog = setTimer(function tick() {
            watchdog = null;
            if (machine.phase === PHASE.ACTIVITY) {
                strikes = isOverlayOpen() ? 0 : strikes + 1;
                if (strikes >= 2) {
                    log('the map was out with no activity open: restored by the watchdog');
                    exit('watchdog');
                    settle();
                    return;
                }
            } else if (machine.phase === PHASE.CLOSING && now() - closingSince > closingLimitMs) {
                log('closing took too long: the map was restored by the watchdog');
                settle();
                return;
            }
            watch();
        }, watchdogMs);
    };

    /**
     * An activity opens: the map goes out of the layout and the app is told to suspend.
     *
     * @param {number} cmid
     * @returns {boolean} Whether this call opened it (false for a second open, which changes nothing).
     */
    const open = (cmid) => {
        const result = machine.open(cmid);
        if (!result.ok) {
            return false;
        }
        strikes = 0;
        // A new activity ends any unwinding of the last one: what is left of its entries is left.
        unwinding = false;
        unwindNext = null;
        run(result.effects);
        clearLoadTimer();
        loadTimer = setTimer(() => {
            loadTimer = null;
            if (machine.phase === PHASE.ACTIVITY) {
                log('the activity did not finish loading in time');
                onLoadTimeout();
            }
        }, loadTimeoutMs);
        watch();
        return true;
    };

    /**
     * The activity is left, by any way. The map stays out until settle().
     *
     * @param {string} reason One of EXIT_REASONS.
     * @returns {{ok: boolean, cmid: ?number}}
     */
    const exit = (reason) => {
        const result = machine.exit(reason);
        if (result.ok) {
            clearLoadTimer();
            closingSince = now();
            run(result.effects);
            watch();
        }
        return {ok: result.ok, cmid: result.cmid};
    };

    /**
     * The host finished closing: the map comes back and the app resumes.
     *
     * @returns {boolean} Whether the map was restored by this call.
     */
    const settle = () => {
        const result = machine.settle();
        run(result.effects);
        return result.ok;
    };

    /**
     * The activity's first page loaded.
     */
    const noteLoaded = () => clearLoadTimer();

    /**
     * Whatever the page says, an activity that is not open must not keep the map out.
     */
    const reconcile = () => {
        if (machine.phase === PHASE.ACTIVITY && !isOverlayOpen()) {
            log('the map was out with no activity open: restored on return to the page');
            exit('visibility');
            settle();
        }
    };

    const onPopState = () => {
        if (unwinding) {
            unwindNext?.();
            return;
        }
        // Back took the entry of this open off. An entry of the activity's own pages (same mark) is not that.
        if (machine.phase === PHASE.ACTIVITY && win.history.state?.[HISTORY_KEY] !== currentSerial) {
            machine.historyConsumed();
            onBack();
        }
    };
    const onPageHide = () => {
        const result = exit('pagehide');
        if (result.ok) {
            log('the page was hidden with an activity open');
        }
    };
    const onVisibility = () => {
        if (doc.visibilityState === 'visible') {
            reconcile();
        }
    };
    const onPageShow = () => reconcile();

    win.addEventListener('popstate', onPopState);
    win.addEventListener('pagehide', onPageHide);
    win.addEventListener('pageshow', onPageShow);
    doc.addEventListener('visibilitychange', onVisibility);

    // A reload keeps the history entry of the activity that was open; with no activity open it means nothing.
    if (win.history.state?.[HISTORY_KEY] !== undefined) {
        try {
            win.history.replaceState(stateWithoutMarker(), '');
        } catch (error) {
            log(`a stale history entry could not be cleaned (${error?.message ?? error})`);
        }
    }

    return {
        /** @returns {boolean} The single guard: whether the map may be on the screen. */
        get mapAllowed() {
            return machine.mapAllowed;
        },
        /** @returns {string} One of PHASE. */
        get phase() {
            return machine.phase;
        },
        open,
        exit,
        settle,
        noteLoaded,
        reconcile,
        /**
         * Remembers where the page is scrolled to. Call it just before the dialog opens, because opening the dialog
         * may scroll the page (it starts below the site header); the map comes back to what was remembered.
         */
        prepare() {
            if (machine.mapAllowed) {
                prepared = {x: win.scrollX, y: win.scrollY};
            }
        },
        /**
         * Removes the listeners and the timers (for tests and for a page that is torn down).
         */
        destroy() {
            win.removeEventListener('popstate', onPopState);
            win.removeEventListener('pagehide', onPageHide);
            win.removeEventListener('pageshow', onPageShow);
            doc.removeEventListener('visibilitychange', onVisibility);
            clearLoadTimer();
            if (watchdog !== null) {
                clearTimer(watchdog);
                watchdog = null;
            }
            unwinding = false;
            unwindNext = null;
        },
    };
};
