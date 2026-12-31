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
 * Host side of the Rumbos iframe: relays messages between Moodle and the app.
 *
 * It contains no Rumbos logic. It verifies who is talking, answers with data
 * computed by Moodle for the current user, opens activities from its own last
 * state (in a popup over the map, or in a new tab), and falls back to the standard course content when the app does not
 * answer. It reads the state again, one request at a time, whenever completion can have changed.
 *
 * @module     format_rumbos/host
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import Ajax from 'core/ajax';
import Config from 'core/config';
import Log from 'core/log';
import {addNotification} from 'core/notification';
import {getString, getStrings} from 'core/str';
import ActivityPopup from 'format_rumbos/popup';
import {createAccessibilityBar} from 'format_rumbos/accessibility_bar';
import {createDisplayPrefs} from 'format_rumbos/display_prefs';
import TutorOverlay from 'format_rumbos/tutor';
import {createPoller} from 'format_rumbos/poller';
import {createRefresher} from 'format_rumbos/refresher';
import {createActivitySession, finishActivityClose} from 'format_rumbos/activity_session';
import {createFocus} from 'format_rumbos/focus';
import {exitScorm} from 'format_rumbos/safe_exit';
import {createStatsGate, statsErrorKind} from 'format_rumbos/stats_gate';
import {createFlight, createSerialQueue} from 'format_rumbos/flow_calls';
import {
    hostDisplayPrefs,
    MESSAGE,
    POPUP_MESSAGE,
    hostActivities,
    hostActivitiesError,
    hostActivityClosed,
    hostActivityEmbedFailed,
    hostActivityEmbedded,
    hostActivityOpenFailed,
    hostActivityOpened,
    hostBrujulaClosed,
    hostCapabilities,
    hostFlowProgress,
    hostFlowProgressError,
    hostFullscreen,
    hostInit,
    hostLaunch,
    hostNextLevel,
    hostOverlay,
    hostResume,
    hostSuspend,
    hostQuizResult,
    hostQuizResultError,
    hostStats,
    hostStatsError,
    embedReasonForStatus,
    embedTransfer,
    hasActivity,
    hostState,
    hostTutorClosed,
    isCourseViewUrl,
    isEmbedType,
    parseAppMessage,
    parsePopupMessage,
    resolveActivityTarget,
    resolveFlowActivityUrl,
    resolveSettingsUrl,
    resolveTutorUrl,
} from 'format_rumbos/protocol';

const SELECTORS = {
    CONTAINER: '[data-region="rumbos-container"]',
    FRAME: '[data-region="rumbos-frame"]',
    FRAME_WRAP: '[data-region="rumbos-frame-wrap"]',
    NOTICE: '[data-region="rumbos-notice"]',
    ACTIVITY_LIST: '[data-region="rumbos-activity-list"]',
    EXIT_FULLSCREEN: '[data-action="rumbos-exit-fullscreen"]',
};

/**
 * How a host page drives the Brujula bubble (local_brujula, docs in its README): an attribute that hides its icon and
 * events that open it and tell when it was minimized. It works without importing the other plugin.
 */
const BRUJULA = {
    HOST_ID: 'brujula-widget-host',
    LAUNCHER_ATTRIBUTE: 'data-brujula-launcher',
    OPEN_EVENT: 'brujula:open',
    CLOSED_EVENT: 'brujula:closed',
};

const CLASSES = {
    FULLSCREEN: 'format-rumbos-fullscreen',
    BODY_FULLSCREEN: 'format-rumbos-fullscreen-open',
    HIDDEN: 'd-none',
    ANIMATE: 'format-rumbos-animate',
};

/** Custom property the stylesheet reads for the height of the area in automatic mode (see styles.css). */
const AUTO_HEIGHT_PROPERTY = '--format-rumbos-auto-height';

/** Custom property with the proportions of the level: the stylesheet narrows the area with them in a low window. */
const RATIO_PROPERTY = '--format-rumbos-ratio';

/** The width below which the area takes a percentage of the screen height instead (the stylesheet's breakpoint). */
const SMALL_SCREEN_QUERY = '(max-width: 767.98px)';

/** A burst of navigations in the activity popup is refreshed once, this long after the last one (ms). */
const NAVIGATION_DEBOUNCE_MS = 400;

/** Minimum time between two refreshes caused by the activity popup navigating (ms). */
const NAVIGATION_REFRESH_MS = 2000;

/** Modules whose popup commits what the package reported before it closes (see safe_exit.js). */
const SAFE_EXIT_MODULES = ['scorm'];

/** A statistics answer is reused for this long; a request for the same group in that time gets it again (ms). */
const STATS_MIN_INTERVAL_MS = 2000;

/** How often an open popup of a module that reports without navigating re-reads the state (ms). */
const POLL_INTERVAL_MS = 15000;

class RumbosHost {
    /**
     * @param {Object} params
     * @param {number} params.courseId
     * @param {string} [params.courseName] The course full name as plain text, for the app's welcome screen.
     * @param {string} [params.userName] The viewer's full name as plain text, printed on the passport stamp.
     * @param {?string} [params.courseCompletedAt] When the viewer completed the course (ISO-8601 UTC), or null.
     * @param {string} params.appOrigin Origin the iframe is expected to talk from.
     * @param {string} params.mode "student" or "editor".
     * @param {{mode: string, min: number, max: number}} [params.size] Height mode of the area and the site limits (px).
     * @param {boolean} [params.canEdit] Whether the user may edit the map (the notices about an empty map are for them).
     * @param {string} params.locale BCP 47 language tag.
     * @param {number} params.timeoutMs How long to wait for embed-ready.
     * @param {string} params.wwwroot Moodle's wwwroot, the base of every URL the host may open.
     * @param {string} params.popupFrameName Name of the activity popup frame.
     * @param {string[]} params.newTabModules Modules whose activities open in a new tab.
     * @param {string[]} [params.pollModules] Modules whose open popup also re-reads the state on an interval.
     * @param {string} [params.popupHeaderSelector] The site header the popup sits below, or empty for the whole window.
     * @param {boolean} [params.popupSession] Whether to mark the session for the popup (the activity pages drop the site chrome).
     * @param {string} [params.tutorUrl] The site's virtual tutor, from the admin setting; empty when the feature is off.
     * @param {number} [params.mapTour] The version of the map's guided tour the user last finished or skipped; 0 when never.
     */
    constructor({
        courseId, courseName = '', userName = '', courseCompletedAt = null, appOrigin, mode,
        size = {mode: 'viewport', min: 0, max: Infinity}, canEdit = false,
        locale, timeoutMs, wwwroot, popupFrameName, newTabModules, pollModules = [], popupHeaderSelector = '', popupSession = true,
        tutorUrl = '', mapTour = 0,
    }) {
        this.courseId = courseId;
        this.courseName = courseName;
        this.userName = userName;
        this.courseCompletedAt = courseCompletedAt;
        this.appOrigin = appOrigin;
        this.mode = mode;
        this.canEdit = canEdit;
        this.mapTour = mapTour;
        this.brujulaOn = false;
        this.brujulaOpen = false;
        this.onBrujulaClosed = this.onBrujulaClosed.bind(this);
        this.size = size;
        this.aspectRatio = null;
        this.resizeObserver = null;
        this.locale = locale;
        this.timeoutMs = timeoutMs;
        this.siteOrigin = window.location.origin;
        this.wwwroot = wwwroot;
        this.popupFrameName = popupFrameName;
        this.newTabModules = newTabModules;
        this.pollModules = pollModules;
        this.popupHeaderSelector = popupHeaderSelector;
        this.popupSession = popupSession;
        // Checked again here: only an https address on this page's own origin is ever framed.
        this.tutorUrl = resolveTutorUrl(tutorUrl, {siteOrigin: this.siteOrigin});
        this.tutor = null;
        this.popupPending = false;
        this.openModname = '';
        this.closing = false;
        // The one record of which activity is open in the overlay, whoever opened it (contract v5.12).
        this.activity = createActivitySession();
        // The activity whose file the app was given to show inside its own page (contract v5.15), until it closes it.
        this.embeddedCmid = null;
        // The focus mode of the page, made when the frame is found (see start()).
        this.focus = null;

        this.state = null;
        this.degraded = false;
        this.fullscreen = false;
        this.timer = null;
        this.scrollY = 0;
        this.returnFocus = null;
        this.popup = null;
        this.strings = {
            overlayClose: 'Close', frameTitle: '{$a}', settingsBlocked: '', tutorTitle: 'Virtual tutor',
            activityLoadFailed: '',
        };
        this.overlayToken = 0;
        this.lastPushed = '';
        // Every read of the state goes through this: one request at a time, whoever asks.
        this.refresher = createRefresher({
            fetch: () => this.fetchState(),
            onState: (state) => this.onStateFetched(state),
            onError: (error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`),
            debounceMs: NAVIGATION_DEBOUNCE_MS,
            minIntervalMs: NAVIGATION_REFRESH_MS,
        });

        // The app's statistics requests: one call per group at a time, and a repeat soon after reuses the answer.
        this.statsGate = createStatsGate({fetch: (groupId) => this.fetchStats(groupId), minIntervalMs: STATS_MIN_INTERVAL_MS});

        // The welcome flow: reads join the one in flight, never reuse an answer, and writes go one at a time in order.
        // Moodle checks everything again; this only keeps a chatty app from piling up requests.
        this.flowReads = createFlight({fetch: (mapId) => this.callFlow('get_flow_progress', {mapid: mapId})});
        this.quizReads = createFlight({fetch: (cmid) => this.callQuiz(cmid)});
        this.nextLevels = createFlight({fetch: (id) => this.callFlow('get_next_level', {nextcourseid: id ?? 0})});
        this.activityLists = createFlight({fetch: () => this.callFlow('list_flow_activities', {})});
        this.flowWrites = createSerialQueue();

        // The same single-flight reader, so a poll that meets a navigation refresh joins it.
        this.poller = createPoller({
            tick: () => this.refresher.load().catch((error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`)),
            intervalMs: POLL_INTERVAL_MS,
        });

        this.onMessage = this.onMessage.bind(this);
        this.onKeydown = this.onKeydown.bind(this);
    }

    /**
     * Tells the app what the site's accessibility menu shows, when the theme has one.
     */
    sendDisplayPrefs() {
        if (this.displayPrefs) {
            this.send(hostDisplayPrefs(this.displayPrefs.current(), this.accessibilityBar !== null));
        }
    }

    /**
     * Puts the site's accessibility bar in the layer that is on top, or back in the page.
     */
    placeAccessibilityBar() {
        this.accessibilityBar?.showIn(this.tutor?.root ?? this.popup?.root ?? (this.fullscreen ? this.frameWrap : null));
    }

    /**
     * Presses one of the theme's accessibility buttons for the app.
     *
     * @param {string} action contrast, font-down or font-up.
     */
    pressDisplayPref(action) {
        this.displayPrefs?.press(action);
    }

    /**
     * Wires the DOM and starts waiting for the app.
     */
    start() {
        this.container = document.querySelector(SELECTORS.CONTAINER);
        this.frame = this.container?.querySelector(SELECTORS.FRAME);
        if (!this.container || !this.frame) {
            return;
        }
        this.frameWrap = this.container.querySelector(SELECTORS.FRAME_WRAP);
        this.notice = this.container.querySelector(SELECTORS.NOTICE);
        this.exitButton = this.container.querySelector(SELECTORS.EXIT_FULLSCREEN);
        this.activityList = document.querySelector(SELECTORS.ACTIVITY_LIST);

        // Focus mode (contract v5.13): while an activity is open the map is out of the layout and suspended.
        this.focus = createFocus({
            frame: this.frame,
            onSuspend: () => this.send(hostSuspend('activity')),
            onResume: () => this.send(hostResume()),
            onBack: () => this.requestClose('back'),
            onLoadTimeout: () => this.activityLoadFailed(),
            isOverlayOpen: () => Boolean(this.popup?.isOpen || this.popupPending),
            log: (text) => Log.debug(`format_rumbos/host: ${text}`),
        });

        this.accessibilityBar = createAccessibilityBar(document);
        this.displayPrefs = createDisplayPrefs({
            doc: document,
            onChange: () => this.sendDisplayPrefs(),
        });

        this.setState('waiting');
        getStrings([
            {key: 'overlayclose', component: 'format_rumbos'},
            {key: 'popupframetitle', component: 'format_rumbos', param: '{$a}'},
            {key: 'settingsblocked', component: 'format_rumbos'},
            {key: 'tutortitle', component: 'format_rumbos'},
            {key: 'activityloadfailed', component: 'format_rumbos'},
        ]).then(([overlayClose, frameTitle, settingsBlocked, tutorTitle, activityLoadFailed]) => {
            this.strings = {overlayClose, frameTitle, settingsBlocked, tutorTitle, activityLoadFailed};
            return true;
        }).catch(() => false);
        window.addEventListener('message', this.onMessage);
        // A page restored from the back/forward cache would keep the mode and state of the
        // moment it was left (editing mode is toggled by reloading the page): start afresh.
        window.addEventListener('pageshow', (event) => {
            if (event.persisted) {
                window.location.reload();
            }
        });
        this.exitButton?.addEventListener('click', () => this.setFullscreen(false));
        document.addEventListener('fullscreenchange', () => this.onNativeFullscreenChange());
        this.timer = window.setTimeout(() => this.degrade('timeout'), this.timeoutMs);
        this.watchWidth();

        // The iframe is in the page HTML, so it can finish loading and send embed-ready
        // before this module is ready to listen, and that message would be lost for good.
        // Restarting the navigation now guarantees the app announces itself to a host that
        // is already listening. It is the original src again: nothing is read or changed.
        this.frame.src = this.frame.getAttribute('src');
    }

    /**
     * Handles a message event; anything not coming from the app is ignored.
     *
     * @param {MessageEvent} event
     */
    onMessage(event) {
        if (this.popup?.isOpen) {
            const popupMessage = parsePopupMessage(event, {siteOrigin: this.siteOrigin, frameWindow: this.popup.frameWindow});
            if (popupMessage) {
                // Escape is the user leaving the activity; "leave" is the frame already gone from it.
                if (popupMessage === POPUP_MESSAGE.ESCAPE) {
                    this.requestClose();
                } else {
                    this.closePopup('finish');
                }
                return;
            }
        }
        const message = parseAppMessage(event, {appOrigin: this.appOrigin, frameWindow: this.frame.contentWindow});
        if (!message) {
            this.noteIgnored(event);
            return;
        }

        switch (message.type) {
            case MESSAGE.EMBED_READY:
                this.clearTimer();
                this.init();
                this.sendDisplayPrefs();
                break;
            case MESSAGE.REQUEST_STATE:
                this.refreshState().then((state) => this.pushState(state)).catch((error) => this.fail(error));
                break;
            case MESSAGE.REQUEST_LAUNCH:
                this.fetchAssertion().then((assertion) => this.send(hostLaunch(assertion)))
                    .catch((error) => this.fail(error));
                break;
            case MESSAGE.OPEN_ACTIVITY:
                this.openActivity(message.cmid);
                break;
            case MESSAGE.OPEN_ACTIVITY_SETTINGS:
                this.openActivitySettings(message.cmid);
                break;
            case MESSAGE.REQUEST_FULLSCREEN:
                // The app follows the host's state: reply with what actually happened (false when denied).
                this.setFullscreen(message.on, false);
                this.send(hostFullscreen(this.fullscreen));
                break;
            case MESSAGE.REQUEST_STATS:
                this.answerStats(message.groupId);
                break;
            case MESSAGE.REQUEST_FLOW_PROGRESS:
                this.answerFlowProgress(message.mapId);
                break;
            case MESSAGE.FLOW_STEP_DONE:
                this.answerFlowWrite(message.mapId, 'set_flow_step_done', {
                    mapid: message.mapId,
                    stepkey: message.stepKey,
                    revision: message.revision,
                    method: message.method,
                });
                break;
            case MESSAGE.FLOW_RESET:
                this.answerFlowReset(message.mapId);
                break;
            case MESSAGE.REQUEST_QUIZ_RESULT:
                this.answerQuizResult(message.cmid);
                break;
            case MESSAGE.ERROR:
                this.degrade('apperror', message.code, message.detail);
                break;
            case MESSAGE.PREFERRED_SIZE:
                this.setPreferredSize(message.aspectRatio);
                break;
            case MESSAGE.NO_CONTENT:
                this.degrade('nocontent', message.reason);
                break;
            default:
                if (!this.onCompanionMessage(message)) {
                    this.onActivityMessage(message);
                }
        }
    }

    /**
     * The messages about what lives next to the map: the tutor, Brujula, the next level and the guided tour.
     *
     * @param {Object} message Parsed message from the app.
     * @returns {boolean} Whether the message was one of these.
     */
    onCompanionMessage(message) {
        switch (message.type) {
            case MESSAGE.TUTOR_OPEN:
                this.openTutor();
                break;
            case MESSAGE.BRUJULA_OPEN:
                this.openBrujula();
                break;
            case MESSAGE.REQUEST_NEXT_LEVEL:
                this.answerNextLevel(message.courseId);
                break;
            case MESSAGE.OPEN_NEXT_LEVEL:
                this.openNextLevel(message.courseId);
                break;
            case MESSAGE.TOUR_DONE:
                this.recordTour(message.version);
                break;
            case MESSAGE.SET_DISPLAY_PREFS:
                this.pressDisplayPref(message.action);
                break;
            default:
                return false;
        }
        return true;
    }

    /**
     * Handles the messages about the activities of a flow step (contract v5.11).
     *
     * @param {{type: string, cmid?: number}} message A validated message from the app.
     */
    onActivityMessage(message) {
        if (message.type === MESSAGE.REQUEST_ACTIVITIES) {
            this.answerActivities();
        } else if (message.type === MESSAGE.ACTIVITY_OPEN) {
            this.openFlowActivity(message.cmid);
        } else if (message.type === MESSAGE.ACTIVITY_EMBED) {
            this.embedFlowActivity(message.cmid);
        } else if (message.type === MESSAGE.ACTIVITY_EMBED_DONE) {
            this.embedDone(message.cmid);
        }
    }

    /**
     * Says, once per type, that the app sent something the host does not act on.
     *
     * Only messages that pass the sender checks are named: a message from anywhere else is not the app's and stays
     * silent. A type the host does not know (or one with the wrong version) used to vanish without a trace, which is
     * how a button that did nothing could not be told from a message that never arrived.
     *
     * @param {MessageEvent} event
     */
    noteIgnored(event) {
        const data = event.data;
        if (event.origin !== this.appOrigin || event.source !== this.frame.contentWindow || !data ||
                typeof data.type !== 'string' || data.type.startsWith('rumbos:popup-')) {
            return;
        }
        const key = `${String(data.type).slice(0, 60)} v=${String(data.v).slice(0, 10)}`;
        if (!this.ignoredSeen) {
            this.ignoredSeen = new Set();
        }
        if (!this.ignoredSeen.has(key) && this.ignoredSeen.size < 20) {
            this.ignoredSeen.add(key);
            Log.warn(`format_rumbos: ignored a message from the app that the host does not handle (${key})`);
        }
    }

    /**
     * Answers a request for the completion counts, in editor mode only.
     *
     * The numbers come from the server, which checks the capability again and returns aggregates only. They go
     * to the app and nowhere else: they are not part of host-init or host-state, not logged and not kept.
     *
     * @param {number} groupId 0 for everyone the user may see.
     */
    answerStats(groupId) {
        if (this.mode !== 'editor') {
            this.send(hostStatsError('capability'));
            return;
        }
        this.statsGate.request(groupId).then((reply) => {
            this.send(reply.error ? hostStatsError(reply.error) : hostStats(reply.stats));
            return true;
        }).catch(() => this.send(hostStatsError('unavailable')));
    }

    /**
     * Reads the completion counts of a group.
     *
     * @param {number} groupId
     * @returns {Promise<Object>}
     */
    fetchStats(groupId) {
        return Ajax.call([{methodname: 'format_rumbos_get_course_stats', args: {courseid: this.courseId, groupid: groupId}}])[0];
    }

    /**
     * Calls one of the welcome-flow functions for this course.
     *
     * @param {string} name The function without the component prefix.
     * @param {Object} args The arguments besides the course.
     * @returns {Promise<Object>}
     */
    callFlow(name, args) {
        return Ajax.call([{methodname: `format_rumbos_${name}`, args: {courseid: this.courseId, ...args}}])[0];
    }

    /**
     * Reads the current user's result in a quiz.
     *
     * @param {number} cmid
     * @returns {Promise<Object>}
     */
    callQuiz(cmid) {
        return this.callFlow('get_quiz_result', {cmid});
    }

    /**
     * Sends the app the flow progress Moodle answered with, or the error form when it cannot be used.
     *
     * The progress is the current user's own, and goes to the app and nowhere else: it is not part of host-init
     * or host-state, not logged and not kept here.
     *
     * @param {string} mapId
     * @param {Object} reply What the function returned.
     */
    sendFlowReply(mapId, reply) {
        if (reply?.error) {
            this.send(hostFlowProgressError(mapId, reply.error));
            return;
        }
        this.send(hostFlowProgress(mapId, reply) ?? hostFlowProgressError(mapId, 'unavailable'));
    }

    /**
     * Answers a request for the flow progress.
     *
     * @param {string} mapId
     */
    answerFlowProgress(mapId) {
        this.flowReads.request(mapId).then((outcome) => {
            this.sendFlowReply(mapId, outcome.error ? {error: 'unavailable'} : outcome.value);
            return true;
        }).catch(() => this.send(hostFlowProgressError(mapId, 'unavailable')));
    }

    /**
     * Records a step and answers with the progress as it is afterwards (Moodle returns it with the write).
     *
     * @param {string} mapId
     * @param {string} name The write function.
     * @param {Object} args Its arguments besides the course.
     */
    answerFlowWrite(mapId, name, args) {
        this.flowWrites.enqueue(() => this.callFlow(name, args)).then((outcome) => {
            this.sendFlowReply(mapId, outcome.error ? {error: 'unavailable'} : outcome.value);
            return true;
        }).catch(() => this.send(hostFlowProgressError(mapId, 'unavailable')));
    }

    /**
     * Answers a reset of the user's own progress, in editor mode only.
     *
     * The server needs the edit capability as well; this keeps a student's page from even asking.
     *
     * @param {string} mapId
     */
    answerFlowReset(mapId) {
        if (this.mode !== 'editor') {
            this.send(hostFlowProgressError(mapId, 'readonly'));
            return;
        }
        this.answerFlowWrite(mapId, 'reset_flow_progress', {mapid: mapId, userid: 0});
    }

    /**
     * Answers a request for the user's result in a quiz, now: nothing is pushed when the activity closes.
     *
     * @param {number} cmid
     */
    answerQuizResult(cmid) {
        this.quizReads.request(cmid).then((outcome) => {
            if (outcome.error) {
                this.send(hostQuizResultError(cmid, statsErrorKind(outcome.error)));
                return false;
            }
            const reply = outcome.value;
            this.send(reply?.error ?
                hostQuizResultError(cmid, reply.error) :
                hostQuizResult(cmid, reply?.result) ?? hostQuizResultError(cmid, 'unavailable'));
            return true;
        }).catch(() => this.send(hostQuizResultError(cmid, 'unavailable')));
    }

    /**
     * Tells the app whether the user can go on to the next level.
     *
     * @param {?number} courseId The course the map names, null to follow the site's chain.
     */
    answerNextLevel(courseId) {
        this.nextLevels.request(courseId).then((outcome) => {
            this.send(hostNextLevel(courseId, outcome.error ? null : outcome.value));
            return true;
        }).catch(() => this.send(hostNextLevel(courseId, null)));
    }

    /**
     * Goes to the next level. Moodle is asked again and gives the address; the app only named the course.
     *
     * When the user can no longer enter, the app is told so and the page stays.
     *
     * @param {?number} courseId
     */
    openNextLevel(courseId) {
        this.nextLevels.request(courseId).then((outcome) => {
            const reply = outcome.error ? null : outcome.value;
            if (reply?.available && isCourseViewUrl(reply.url, {wwwroot: this.wwwroot, courseId: reply.id})) {
                window.location.assign(reply.url);
            } else {
                this.send(hostNextLevel(courseId, null));
            }
            return true;
        }).catch(() => this.send(hostNextLevel(courseId, null)));
    }

    /**
     * Answers embed-ready with the first state and a fresh assertion.
     *
     * @returns {Promise}
     */
    init() {
        return Promise.all([this.refreshState(), this.fetchAssertion()])
            .then(([state, assertion]) => {
                this.adoptBrujula();
                this.lastPushed = this.signature(state);
                this.send(hostInit({
                    mode: this.mode,
                    locale: this.locale,
                    courseId: this.courseId,
                    courseName: this.courseName,
                    userName: this.userName,
                    courseCompletedAt: this.courseCompletedAt,
                    assertion,
                    state,
                    capabilities: this.capabilities(),
                    preferences: {mapTour: this.mapTour},
                }));
                this.setState('ready');
                return true;
            })
            .catch((error) => this.fail(error));
    }

    /**
     * What the host can do for the app, announced in host-init (contract v5.10). Only features that are on.
     *
     * @returns {Object}
     */
    capabilities() {
        return hostCapabilities({tutor: Boolean(this.tutorUrl), canEdit: this.canEdit, brujula: this.brujulaOn, embed: true});
    }

    /**
     * Takes over the Brujula assistant's launcher when the page has it (contract v5.14).
     *
     * The floating icon would sit on top of the map's own buttons, so the app offers Brujula as one of its buttons
     * and this hides the icon. Brujula is another plugin: nothing here depends on it, and when its host element is
     * not on the page the app is simply not told about it.
     */
    adoptBrujula() {
        if (this.brujulaOn || !document.getElementById(BRUJULA.HOST_ID)) {
            return;
        }
        this.brujulaOn = true;
        document.documentElement.setAttribute(BRUJULA.LAUNCHER_ATTRIBUTE, 'hidden');
        window.addEventListener(BRUJULA.CLOSED_EVENT, this.onBrujulaClosed);
    }

    /**
     * Gives the icon back and stops listening, when the app is gone.
     */
    releaseBrujula() {
        if (!this.brujulaOn) {
            return;
        }
        this.brujulaOn = false;
        this.brujulaOpen = false;
        document.documentElement.removeAttribute(BRUJULA.LAUNCHER_ATTRIBUTE);
        window.removeEventListener(BRUJULA.CLOSED_EVENT, this.onBrujulaClosed);
    }

    /**
     * Opens the Brujula chat panel when the app asks. The request has no fields.
     *
     * It is ignored when the page has no Brujula, and while an overlay is open (the app is not in front of the user).
     */
    openBrujula() {
        if (!this.brujulaOn || this.popup?.isOpen || this.popupPending || this.tutor?.isOpen) {
            return;
        }
        this.brujulaOpen = true;
        window.dispatchEvent(new Event(BRUJULA.OPEN_EVENT));
    }

    /**
     * The panel was minimized: tell the app, which gives the focus back to its button. Only after it was asked to open.
     */
    onBrujulaClosed() {
        if (!this.brujulaOpen) {
            return;
        }
        this.brujulaOpen = false;
        this.send(hostBrujulaClosed());
    }

    /**
     * Remembers, for the user, that they finished or skipped a version of the map's guided tour.
     *
     * There is no answer: the app already moved on, and if this fails the tour is shown once more.
     *
     * @param {number} version
     */
    recordTour(version) {
        this.mapTour = Math.max(this.mapTour, version);
        Ajax.call([{methodname: 'format_rumbos_set_map_tour', args: {courseid: this.courseId, version}}])[0]
            .catch((error) => Log.debug(`format_rumbos/host: the tour was not saved (${error?.message ?? error})`));
    }

    /**
     * Answers a request for the activities a flow step may show, for users who may edit the map only (contract v5.11).
     *
     * The list comes from the server, which checks the capability again. It goes to the app and nowhere else, and it
     * carries no address.
     */
    answerActivities() {
        if (!this.canEdit) {
            this.send(hostActivitiesError('capability'));
            return;
        }
        this.activityLists.request(this.courseId).then((outcome) => {
            if (outcome.error) {
                this.send(hostActivitiesError(statsErrorKind(outcome.error)));
                return false;
            }
            this.send(hostActivities(outcome.value) ?? hostActivitiesError('unavailable'));
            return true;
        }).catch(() => this.send(hostActivitiesError('unavailable')));
    }

    /**
     * Opens an activity of a flow step in the overlay, when the app asks (contract v5.11).
     *
     * The app names the activity by its course module id and nothing else. Moodle decides whether this user may open
     * it and builds the address, which this checks once more and keeps to itself: the app is told only that the
     * activity opened or why it did not. A request made while another overlay is open is ignored, as the others are.
     *
     * @param {number} cmid
     */
    async openFlowActivity(cmid) {
        if (this.popup?.isOpen || this.popupPending || this.tutor?.isOpen) {
            return;
        }
        let reply = null;
        try {
            reply = await this.callFlow('resolve_flow_activity', {cmid});
        } catch (error) {
            Log.debug(`format_rumbos/host: ${error?.message ?? error}`);
            this.send(hostActivityOpenFailed(cmid, statsErrorKind(error) === 'capability' ? 'forbidden' : 'not_found'));
            return;
        }
        const url = reply?.error ? null : resolveFlowActivityUrl(reply?.url, {siteOrigin: this.siteOrigin, wwwroot: this.wwwroot});
        if (!url) {
            this.send(hostActivityOpenFailed(cmid, reply?.error));
            return;
        }
        // Another overlay may have opened while Moodle was answering.
        if (this.popup?.isOpen || this.popupPending || this.tutor?.isOpen) {
            return;
        }
        // The overlay records the activity and tells the app it opened (see showPopup), as for a map click.
        await this.openPopup({url, title: String(reply.title ?? ''), modname: String(reply.modname ?? ''), cmid});
    }

    /**
     * Gives the app the file of an activity to show inside its own page, when it asks (contract v5.15).
     *
     * The app names the activity by its course module id and nothing else. The bytes come from the plugin's embed page
     * (same origin, with the student's session), which applies Moodle's own checks and records the view as opening the
     * resource does. The app is told only the type, the name and the bytes, or why not: it then falls back to the
     * overlay for anything it cannot show. No overlay opens, so the map stays where it is.
     *
     * @param {number} cmid
     */
    async embedFlowActivity(cmid) {
        if (this.popup?.isOpen || this.popupPending || this.tutor?.isOpen) {
            return;
        }
        const file = await this.fetchEmbeddedFile(cmid);
        const message = file.error ? null : hostActivityEmbedded(cmid, file);
        if (!message) {
            this.send(hostActivityEmbedFailed(cmid, file.error ?? 'unsupported'));
            return;
        }
        this.embeddedCmid = cmid;
        this.send(message, embedTransfer(message));
    }

    /**
     * Reads the file of a resource from the plugin's embed page.
     *
     * @param {number} cmid
     * @returns {Promise<{type: string, name: string, data: ArrayBuffer}|{error: string}>}
     */
    async fetchEmbeddedFile(cmid) {
        const url = new URL('/course/format/rumbos/embed.php', this.siteOrigin + this.wwwrootPath());
        url.searchParams.set('id', String(cmid));
        url.searchParams.set('sesskey', Config.sesskey);
        try {
            const response = await fetch(url, {credentials: 'same-origin', redirect: 'error', cache: 'no-store'});
            if (!response.ok) {
                return {error: embedReasonForStatus(response.status)};
            }
            const type = (response.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
            if (!isEmbedType(type)) {
                return {error: 'unsupported'};
            }
            let name = '';
            try {
                name = decodeURIComponent(response.headers.get('X-Rumbos-File-Name') ?? '');
            } catch (error) {
                name = '';
            }
            return {type, name, data: await response.arrayBuffer()};
        } catch (error) {
            Log.debug(`format_rumbos/host: the file could not be read (${error?.message ?? error})`);
            return {error: 'unavailable'};
        }
    }

    /**
     * The path of the Moodle site, "" for a site at the root of its host.
     *
     * @returns {string}
     */
    wwwrootPath() {
        return new URL(this.wwwroot, this.siteOrigin).pathname.replace(/\/+$/, '');
    }

    /**
     * The app closed the sheet that showed an activity's file: say so as a close of that activity, after the refreshed
     * state, once and only for the file it was given (contract v5.15). A message for another id changes nothing.
     *
     * @param {number} cmid
     */
    embedDone(cmid) {
        if (this.embeddedCmid !== cmid) {
            return;
        }
        this.embeddedCmid = null;
        finishActivityClose({
            cmid,
            refresh: () => this.refresher.flush(),
            onState: (state) => this.pushState(state),
            // There is no overlay to close: the file was shown in the app's own page.
            stillCurrent: () => false,
            overlayClosed: () => undefined,
            activityClosed: (id) => this.send(hostActivityClosed(id)),
            log: (text) => Log.debug(`format_rumbos/host: ${text}`),
        });
    }

    /**
     * Opens the virtual tutor over the page, when the app asks and the feature is on.
     *
     * The request carries nothing: the address is the admin setting. It is ignored while another overlay is open
     * (the app is not in front of the user then) and when the tutor is already open.
     */
    openTutor() {
        if (!this.tutorUrl || this.tutor?.isOpen || this.popup?.isOpen || this.popupPending) {
            return;
        }
        if (!this.tutor) {
            this.tutor = new TutorOverlay({
                title: this.strings.tutorTitle,
                closeLabel: this.strings.overlayClose,
                onClose: () => {
                    this.placeAccessibilityBar();
                    this.send(hostTutorClosed());
                },
            });
        }
        // Inside the element that is in the browser's full screen when there is one: nothing else is shown there.
        const inNativeFullscreen = document.fullscreenElement && document.fullscreenElement === this.frameWrap;
        try {
            this.tutor.open(this.tutorUrl, this.frame, inNativeFullscreen ? this.frameWrap : document.body);
            this.placeAccessibilityBar();
        } catch (error) {
            Log.error(`format_rumbos: the virtual tutor overlay could not be opened (${error?.message ?? error})`);
            this.tutor.close();
            this.tutor = null;
        }
    }

    /**
     * Reads the current user's course state, joining the read already in flight if there is one.
     *
     * @returns {Promise<Object>}
     */
    refreshState() {
        return this.refresher.load();
    }

    /**
     * The request itself; use refreshState(), which never runs two at once.
     *
     * @returns {Promise<Object>}
     */
    fetchState() {
        return Ajax.call([{methodname: 'format_rumbos_get_course_state', args: {courseid: this.courseId}}])[0];
    }

    /**
     * Remembers a state that was just read and, while the activity popup is open, tells the app if it changed.
     *
     * The app is not looking at the map then, but it keeps the progress it will show when the popup closes.
     *
     * @param {Object} state
     */
    onStateFetched(state) {
        this.state = state;
        if (this.popup?.isOpen && this.signature(state) !== this.lastPushed) {
            this.pushState(state);
        }
    }

    /**
     * Sends the app a state and remembers what it has been told.
     *
     * @param {Object} state
     */
    pushState(state) {
        this.lastPushed = this.signature(state);
        this.send(hostState(state));
    }

    /**
     * What identifies a state apart from the time it was generated.
     *
     * @param {Object} state
     * @returns {string}
     */
    signature(state) {
        return JSON.stringify({...state, generatedAt: undefined});
    }

    /**
     * Fetches a fresh launch assertion.
     *
     * @returns {Promise<string>}
     */
    fetchAssertion() {
        return Ajax.call([{methodname: 'format_rumbos_get_launch_assertion', args: {courseid: this.courseId}}])[0]
            .then((result) => result.assertion);
    }

    /**
     * Posts a message to the app, always with an explicit target origin.
     *
     * @param {Object} message
     * @param {Transferable[]} [transfer] Buffers moved to the app instead of copied (the file of an embedded activity).
     */
    send(message, transfer = []) {
        if (!this.degraded && this.frame.contentWindow) {
            this.frame.contentWindow.postMessage(message, this.appOrigin, transfer);
        }
    }

    /**
     * Opens an activity from the host's own last state only: in the popup over the map, or in a new tab.
     *
     * @param {number} cmid
     */
    openActivity(cmid) {
        if (this.popup?.isOpen || this.popupPending) {
            return;
        }
        const target = resolveActivityTarget(this.state, cmid, {
            siteOrigin: this.siteOrigin,
            wwwroot: this.wwwroot,
            newTabModules: this.newTabModules,
        });
        if (!target) {
            return;
        }
        if (target.target === 'tab') {
            // The click that started this happened in the app's frame; browsers pass that activation to
            // this window. Where they do not (Safari), the activity opens here rather than not at all.
            if (!window.open(target.url, '_blank', 'noopener')) {
                window.location.assign(target.url);
            }
            return;
        }
        this.openPopup({...target, cmid});
    }

    /**
     * Opens an activity's settings page (where its completion is configured) in a new tab, for the map editor only.
     *
     * The app only names the activity. Whether the user may configure it, and the address, come from Moodle.
     * Anything that is not editor mode, or not in the host's own last state, is ignored without an answer.
     *
     * @param {number} cmid
     */
    openActivitySettings(cmid) {
        if (this.mode !== 'editor' || !hasActivity(this.state, cmid)) {
            return;
        }
        Ajax.call([{methodname: 'format_rumbos_get_activity_settings_url', args: {courseid: this.courseId, cmid}}])[0]
            .then(({url}) => {
                const target = resolveSettingsUrl(url, {wwwroot: this.wwwroot});
                if (target && !window.open(target, '_blank', 'noopener')) {
                    // The new tab was blocked. Leaving this page could lose unsaved work in the map editor.
                    return addNotification({message: this.strings.settingsBlocked, type: 'warning'});
                }
                return null;
            })
            .catch((error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`));
    }

    /**
     * Marks the session as having a popup open, then shows the popup.
     *
     * The marker is what lets the activity page drop the site chrome; it has to be stored before the
     * frame requests the page. If it cannot be stored the popup still opens, only with the chrome.
     *
     * @param {{url: string, title: string, modname: string, cmid: number}} target
     * @returns {Promise<boolean>} Whether this call showed the popup (false when another one took over meanwhile).
     */
    async openPopup(target) {
        if (!this.popup) {
            this.popup = this.createPopup();
        }
        this.overlayToken += 1;
        const token = this.overlayToken;
        if (this.popupSession) {
            this.popupPending = true;
            try {
                await Ajax.call([{methodname: 'format_rumbos_start_popup_session', args: {cmid: target.cmid}}])[0];
            } catch (error) {
                Log.debug(`format_rumbos/host: ${error?.message ?? error}`);
            }
            this.popupPending = false;
        }
        if (token === this.overlayToken) {
            this.showPopup(target);
            return true;
        }
        return false;
    }

    /**
     * Shows the popup and tells the app an overlay is above it.
     *
     * @param {{url: string, title: string, modname: string, cmid: number}} target
     */
    showPopup({url, title, modname, cmid}) {
        // Anything outside the element that is in the browser's full screen is not shown, so the popup goes
        // inside it. Opening an activity then does not end the full screen, and neither does closing it.
        const inNativeFullscreen = document.fullscreenElement && document.fullscreenElement === this.frameWrap;
        this.openModname = modname;
        // Before the dialog opens, which scrolls the page to the top when it starts below the site header.
        this.focus?.prepare();
        this.popup.open(url, title, this.frame, inNativeFullscreen ? this.frameWrap : document.body, {
            headerSelector: inNativeFullscreen ? '' : this.popupHeaderSelector,
        });
        this.placeAccessibilityBar();
        this.send(hostOverlay(true));
        // The same record serves the app's message and, later, the close: the id it opened with is the id it closes with.
        if (this.activity.begin(cmid)) {
            this.send(hostActivityOpened(cmid));
        }
        // After the messages above, so the app hears the overlay and the activity before it hears that it is suspended.
        this.focus?.open(cmid);
        if (this.pollModules.includes(modname)) {
            // A package reporting inside its own frame loads no page, so nothing else would notice it.
            this.poller.start();
        }
    }

    /**
     * @returns {ActivityPopup}
     */
    createPopup() {
        return new ActivityPopup({
            frameName: this.popupFrameName,
            closeLabel: this.strings.overlayClose,
            frameTitle: (title) => this.strings.frameTitle.replace('{$a}', () => title),
            onClose: () => this.requestClose(),
            onLoad: () => this.onPopupLoad(),
        });
    }

    /**
     * The activity frame finished a navigation: leave if it went to the course page, else refresh the progress.
     *
     * Completion can change on any page of the activity (viewing it, a submission, the review page that
     * follows a quiz), so every navigation asks for a refresh; the refresher debounces and spaces them.
     */
    onPopupLoad() {
        this.focus?.noteLoaded();
        const href = this.popup?.currentHref();
        if (href && isCourseViewUrl(href, {wwwroot: this.wwwroot, courseId: this.courseId})) {
            // "Continue" and "Back to course" end here: the map is already behind the popup.
            this.closePopup('finish');
            return;
        }
        this.refresher.schedule();
    }

    /**
     * The user asked to leave: save what the activity holds first, where that is needed, then close.
     *
     * For a SCORM package the player's adapter is told to store the package's values (see safe_exit.js).
     * Whatever happens, the popup closes: a failure is logged, never shown as a stuck dialog.
     *
     * @param {string} [reason] Why the activity is left, for the focus mode ("close" or "back").
     * @returns {Promise}
     */
    async requestClose(reason = 'close') {
        if (!this.popup?.isOpen || this.closing) {
            return;
        }
        if (!SAFE_EXIT_MODULES.includes(this.openModname)) {
            this.closePopup(reason);
            return;
        }
        this.closing = true;
        const token = this.overlayToken;
        try {
            const result = await exitScorm(this.popup.frameWindow);
            if (!result.ok) {
                Log.warn(`format_rumbos/host: the activity did not confirm the save before closing (${result.reason})`);
            }
        } catch (error) {
            Log.warn(`format_rumbos/host: leaving the activity failed (${error?.message ?? error})`);
        }
        this.closing = false;
        // The frame may have left the activity while the commit ran, which already closed the popup.
        if (token === this.overlayToken) {
            this.closePopup(reason);
        }
    }

    /**
     * The activity did not finish loading in time: tell the student and give the map back.
     */
    activityLoadFailed() {
        if (this.strings.activityLoadFailed) {
            addNotification({message: this.strings.activityLoadFailed, type: 'warning'});
        }
        this.closePopup('loadfail');
    }

    /**
     * Closes the popup, then gives the app the refreshed state and tells it the overlay is gone.
     *
     * @param {string} [reason] Why the activity is left, one of the focus mode's exit reasons.
     */
    closePopup(reason = 'close') {
        if (!this.popup?.isOpen) {
            return;
        }
        this.popup.close();
        this.placeAccessibilityBar();
        // The map stays out of the layout until finishClose() ends: never shown stale, never shown half way.
        this.focus?.exit(reason);
        const cmid = this.activity.end();
        if (this.popupSession) {
            Ajax.call([{methodname: 'format_rumbos_end_popup_session', args: {}}])[0]
                .catch((error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`));
        }
        this.poller.stop();
        // Nothing is read on a timer while no overlay is open; the close has its own read below.
        this.refresher.cancel();
        this.finishClose(this.overlayToken, cmid);
    }

    /**
     * After closing: the refreshed state first (for a limited time), then the end of the overlay, then the message
     * that the activity closed, once and with the id it opened with (contract v5.12).
     *
     * @param {number} token Which popup was closed.
     * @param {?number} cmid The activity the popup showed, to tell the app it closed.
     * @returns {Promise}
     */
    finishClose(token, cmid = null) {
        return finishActivityClose({
            cmid,
            // Not a read that began before the close: the last page of the activity may have changed it.
            refresh: () => this.refresher.flush(),
            onState: (state) => this.pushState(state),
            // Another popup may have been opened while the state was loading: that one owns the overlay flag.
            stillCurrent: () => token === this.overlayToken,
            overlayClosed: () => this.send(hostOverlay(false)),
            activityClosed: (id) => this.send(hostActivityClosed(id)),
            // Last, whatever went before: the map comes back and the app is told to resume.
            settled: () => this.focus?.settle(),
            log: (text) => Log.debug(`format_rumbos/host: ${text}`),
        });
    }

    /**
     * Follows the width of the container, so that in automatic mode the height keeps the proportions of the level.
     *
     * The stylesheet ignores the height set here on small screens and in full screen, so nothing is undone when
     * those start or end.
     */
    watchWidth() {
        if (this.size.mode !== 'auto' || typeof ResizeObserver === 'undefined') {
            return;
        }
        this.lastWidth = this.container.getBoundingClientRect().width;
        this.resizeObserver = new ResizeObserver(() => {
            // Setting the height also resizes the container: only a change of width needs a new height.
            const width = this.container.getBoundingClientRect().width;
            if (width !== this.lastWidth) {
                this.lastWidth = width;
                this.updateAutoHeight(false);
            }
        });
        this.resizeObserver.observe(this.container);
    }

    /**
     * The app says which proportions the level on display has (contract v5.5).
     *
     * It only matters in automatic mode; in any other mode the course settings decide and it is ignored.
     *
     * @param {number} aspectRatio Width divided by height, already validated.
     */
    setPreferredSize(aspectRatio) {
        if (this.size.mode !== 'auto' || this.degraded || aspectRatio === this.aspectRatio) {
            return;
        }
        this.aspectRatio = aspectRatio;
        this.container.style.setProperty(RATIO_PROPERTY, String(aspectRatio));
        this.updateAutoHeight(true);
    }

    /**
     * Sets the height of the area from its width and the proportions of the level, within the site limits.
     *
     * @param {boolean} animate Whether the change is a different level (animated) or only a resize (immediate).
     */
    updateAutoHeight(animate) {
        if (!this.aspectRatio || !this.frameWrap) {
            return;
        }
        const width = this.container.getBoundingClientRect().width;
        const target = Math.round(Math.min(this.size.max, Math.max(this.size.min, width / this.aspectRatio)));
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const visible = !window.matchMedia(SMALL_SCREEN_QUERY).matches && !this.fullscreen;
        if (animate && visible && !reducedMotion) {
            if (!this.container.style.getPropertyValue(AUTO_HEIGHT_PROPERTY)) {
                // The reserved box has no height to animate from: start where it is.
                this.container.style.setProperty(AUTO_HEIGHT_PROPERTY, `${this.frameWrap.getBoundingClientRect().height}px`);
                this.frameWrap.getBoundingClientRect();
            }
            this.frameWrap.classList.add(CLASSES.ANIMATE);
        } else {
            this.frameWrap.classList.remove(CLASSES.ANIMATE);
        }
        this.container.style.setProperty(AUTO_HEIGHT_PROPERTY, `${target}px`);
    }

    /**
     * Toggles the full screen mode and, where the browser allows it, also the browser's own full screen.
     *
     * The mode is a CSS overlay that always works (iPhone Safari has no Fullscreen API for arbitrary
     * elements, and any browser may refuse the request), so a refused native request changes nothing
     * the app can see. While it is on, the host's exit control owns the top-right corner (styles.css).
     *
     * @param {boolean} on
     * @param {boolean} notify Tell the app the new state (every change is reported, whoever caused it).
     */
    setFullscreen(on, notify = true) {
        if (on === this.fullscreen || !this.frameWrap) {
            return;
        }
        this.fullscreen = on;
        this.placeAccessibilityBar();

        if (on) {
            this.returnFocus = document.activeElement;
            this.scrollY = window.scrollY;
            this.frameWrap.classList.add(CLASSES.FULLSCREEN);
            this.frameWrap.setAttribute('role', 'dialog');
            this.frameWrap.setAttribute('aria-modal', 'true');
            this.frameWrap.setAttribute('aria-label', this.frame.getAttribute('title'));
            document.body.classList.add(CLASSES.BODY_FULLSCREEN);
            if (this.exitButton) {
                this.exitButton.hidden = false;
            }
            document.addEventListener('keydown', this.onKeydown);
            this.frame.focus();
            this.requestNativeFullscreen();
        } else {
            document.removeEventListener('keydown', this.onKeydown);
            this.leaveNativeFullscreen();
            this.frameWrap.classList.remove(CLASSES.FULLSCREEN);
            this.frameWrap.removeAttribute('role');
            this.frameWrap.removeAttribute('aria-modal');
            this.frameWrap.removeAttribute('aria-label');
            document.body.classList.remove(CLASSES.BODY_FULLSCREEN);
            if (this.exitButton) {
                this.exitButton.hidden = true;
            }
            window.scrollTo(0, this.scrollY);
            if (this.returnFocus && document.contains(this.returnFocus)) {
                this.returnFocus.focus({preventScroll: true});
            }
            this.returnFocus = null;
        }

        if (notify) {
            this.send(hostFullscreen(on));
        }
    }

    /**
     * Asks the browser for its own full screen on the wrapper. A refusal is fine: the overlay stays.
     */
    requestNativeFullscreen() {
        // A popup already open in the body would be hidden by the browser's full screen; the overlay will do.
        if (typeof this.frameWrap.requestFullscreen !== 'function' || document.fullscreenElement || this.popup?.isOpen) {
            return;
        }
        try {
            Promise.resolve(this.frameWrap.requestFullscreen({navigationUI: 'hide'}))
                .catch((error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`));
        } catch (error) {
            Log.debug(`format_rumbos/host: ${error?.message ?? error}`);
        }
    }

    /**
     * Leaves the browser's own full screen if the wrapper is in it.
     */
    leaveNativeFullscreen() {
        if (document.fullscreenElement && document.fullscreenElement === this.frameWrap) {
            document.exitFullscreen().catch((error) => Log.debug(`format_rumbos/host: ${error?.message ?? error}`));
        }
    }

    /**
     * The browser's full screen ended. If the user did it (the browser handles Escape itself there and
     * the page never sees the key), the mode ends too, and the app is told.
     */
    onNativeFullscreenChange() {
        if (document.fullscreenElement || !this.fullscreen) {
            return;
        }
        // An open popup stays where it is: it is a fixed dialog, so it keeps showing without the full screen
        // (moving its frame to the body would reload the activity, and a quiz attempt would be lost).
        this.setFullscreen(false);
    }

    /**
     * Escape leaves full screen when the focus is in the host page.
     *
     * @param {KeyboardEvent} event
     */
    onKeydown(event) {
        // One Escape closes one thing: the tutor over the map takes it first.
        if (event.key === 'Escape' && !event.defaultPrevented && !this.tutor?.isOpen) {
            this.setFullscreen(false);
        }
    }

    /**
     * A host-side failure (an external function or the reply): log it and fall back.
     *
     * @param {Error} error
     */
    fail(error) {
        Log.debug(`format_rumbos/host: ${error?.message ?? error}`);
        this.degrade('error');
    }

    /**
     * Publishes the host state on the container: waiting, ready or degraded (with the reason).
     * It is for debugging and for tests; nothing else reads it.
     *
     * @param {string} state
     * @param {string} reason
     */
    setState(state, reason = '') {
        this.container.dataset.state = state;
        if (reason) {
            this.container.dataset.reason = reason;
        }
    }

    clearTimer() {
        if (this.timer !== null) {
            window.clearTimeout(this.timer);
            this.timer = null;
        }
    }

    /**
     * Gives up on the app: hides the iframe and shows the standard content.
     *
     * Students are never left on a blank page; teachers also get a notice
     * explaining what happened. A second call does nothing, so a repeated message from the app is ignored.
     *
     * @param {string} reason "timeout", "error" (a host call failed), "apperror" (the app reported an error)
     *      or "nocontent" (the app has nothing to show this user)
     * @param {string} code Error code reported by the app, for "apperror"; the reason it gave, for "nocontent".
     * @param {string} detail Untrusted text reported by the app; only ever rendered with textContent.
     */
    degrade(reason, code = '', detail = '') {
        if (this.degraded) {
            return;
        }
        this.degraded = true;
        this.setState('degraded', ['apperror', 'nocontent'].includes(reason) ? code : reason);
        this.clearTimer();
        this.refresher.cancel();
        this.poller.stop();
        this.resizeObserver?.disconnect();
        this.setFullscreen(false);
        // The app is gone: nothing to tell it, and the page must not be left behind a dialog.
        this.tutor?.close();
        this.releaseBrujula();
        window.removeEventListener('message', this.onMessage);

        this.frameWrap?.classList.add(CLASSES.HIDDEN);
        this.frame.removeAttribute('src');

        if (this.activityList?.tagName === 'DETAILS') {
            this.activityList.open = true;
        }

        // The notice about an empty map is for everyone who can edit it, whatever the editing switch says:
        // it tells them what to do. The others are for the map editor, who was looking at the app.
        const notified = reason === 'nocontent' ? this.canEdit : this.mode === 'editor';
        if (notified && this.notice) {
            this.showNotice(reason, code)
                .then((text) => {
                    this.notice.textContent = detail ? `${text} ${detail}` : text;
                    this.notice.classList.remove(CLASSES.HIDDEN);
                    return text;
                })
                .catch(() => {
                    this.notice.classList.remove(CLASSES.HIDDEN);
                });
        }
    }

    /**
     * The text that explains to a user who can edit why the app was replaced by the standard content.
     *
     * @param {string} reason See degrade().
     * @param {string} code See degrade().
     * @returns {Promise<string>}
     */
    showNotice(reason, code) {
        switch (reason) {
            case 'apperror':
                return getString('fallback_apperror', 'format_rumbos', code);
            case 'nocontent':
                return getString(code === 'empty_map' ? 'fallback_emptymap' : 'fallback_nomap', 'format_rumbos');
            case 'timeout':
                return getString('fallback_timeout', 'format_rumbos');
            default:
                return getString('fallback_error', 'format_rumbos');
        }
    }
}

/**
 * Starts the host for the Rumbos container on the page.
 *
 * @param {Object} params See RumbosHost.
 */
export const init = (params) => {
    new RumbosHost(params).start();
};
