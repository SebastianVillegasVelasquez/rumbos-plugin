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
 * Pure helpers for the host <-> Rumbos app postMessage protocol (contract v5, up to v5.13).
 *
 * Nothing here touches the DOM or Moodle APIs, so it can be unit tested with
 * plain Node (see tests/js).
 *
 * @module     format_rumbos/protocol
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

export const PROTOCOL_VERSION = 1;

export const MESSAGE = {
    EMBED_READY: 'rumbos:embed-ready',
    REQUEST_STATE: 'rumbos:request-state',
    REQUEST_LAUNCH: 'rumbos:request-launch',
    OPEN_ACTIVITY: 'rumbos:open-activity',
    OPEN_ACTIVITY_SETTINGS: 'rumbos:open-activity-settings',
    REQUEST_FULLSCREEN: 'rumbos:request-fullscreen',
    REQUEST_STATS: 'rumbos:request-stats',
    REQUEST_FLOW_PROGRESS: 'rumbos:request-flow-progress',
    FLOW_STEP_DONE: 'rumbos:flow-step-done',
    REQUEST_QUIZ_RESULT: 'rumbos:request-quiz-result',
    FLOW_RESET: 'rumbos:flow-reset',
    REQUEST_NEXT_LEVEL: 'rumbos:request-next-level',
    OPEN_NEXT_LEVEL: 'rumbos:open-next-level',
    TUTOR_OPEN: 'rumbos:tutor-open',
    BRUJULA_OPEN: 'rumbos:brujula-open',
    SET_DISPLAY_PREFS: 'rumbos:set-display-prefs',
    TOUR_DONE: 'rumbos:tour-done',
    REQUEST_ACTIVITIES: 'rumbos:request-activities',
    ACTIVITY_OPEN: 'rumbos:activity-open',
    ACTIVITY_EMBED: 'rumbos:activity-embed',
    ACTIVITY_EMBED_DONE: 'rumbos:activity-embed-done',
    ERROR: 'rumbos:error',
    NO_CONTENT: 'rumbos:no-content',
    PREFERRED_SIZE: 'rumbos:preferred-size',
    HOST_INIT: 'rumbos:host-init',
    HOST_STATE: 'rumbos:host-state',
    HOST_LAUNCH: 'rumbos:host-launch',
    HOST_FULLSCREEN: 'rumbos:host-fullscreen',
    HOST_STATS: 'rumbos:host-stats',
    HOST_OVERLAY: 'rumbos:host-overlay',
    HOST_FLOW_PROGRESS: 'rumbos:host-flow-progress',
    HOST_QUIZ_RESULT: 'rumbos:host-quiz-result',
    HOST_NEXT_LEVEL: 'rumbos:host-next-level',
    TUTOR_CLOSED: 'rumbos:host-tutor-closed',
    BRUJULA_CLOSED: 'rumbos:host-brujula-closed',
    HOST_ACTIVITIES: 'rumbos:host-activities',
    HOST_ACTIVITY_OPENED: 'rumbos:host-activity-opened',
    HOST_ACTIVITY_OPEN_FAILED: 'rumbos:host-activity-open-failed',
    HOST_ACTIVITY_CLOSED: 'rumbos:host-activity-closed',
    HOST_ACTIVITY_EMBEDDED: 'rumbos:host-activity-embedded',
    HOST_ACTIVITY_EMBED_FAILED: 'rumbos:host-activity-embed-failed',
    HOST_SUSPEND: 'rumbos:host-suspend',
    HOST_RESUME: 'rumbos:host-resume',
    HOST_DISPLAY_PREFS: 'rumbos:host-display-prefs',
};

/**
 * Messages the activity page inside the popup sends to the host (same origin, not part of the app contract).
 */
export const POPUP_MESSAGE = {
    LEAVE: 'rumbos:popup-leave',
    ESCAPE: 'rumbos:popup-escape',
};

/** Error codes the app may report (contract v5.1). */
export const ERROR_CODES = ['launch_failed', 'token_refresh_failed', 'app_crashed', 'protocol_unsupported'];

/** Reasons the app may give for having nothing to show (contract v5.5). */
export const NO_CONTENT_REASONS = ['no_saved_map', 'empty_map'];

/** Errors the host may answer a statistics request with (contract v5.7). */
export const STATS_ERRORS = ['capability', 'unavailable'];

/** How a welcome-flow step may have been completed (contract v5.8). */
export const FLOW_METHODS = ['completed', 'fallback', 'unavailable'];

/** Errors the host may answer a flow progress request with (contract v5.8). */
export const FLOW_ERRORS = ['readonly', 'unavailable'];

/** Errors the host may answer a quiz result request with (contract v5.8). */
export const QUIZ_ERRORS = ['not_found', 'unavailable', 'capability'];

/** Why a quiz result is what it is: the values of its `reason` (contract v5.9). */
export const QUIZ_REASONS = ['ok', 'no_attempts', 'in_progress', 'preview_only', 'cannot_attempt', 'not_graded_yet'];

/** Why an activity of a flow step could not be opened (contract v5.11). */
export const ACTIVITY_OPEN_REASONS = ['not_found', 'forbidden', 'unsupported'];

/** Why the host could not give the app the file of an activity to show inside its page (contract v5.15). */
export const ACTIVITY_EMBED_REASONS = ['not_found', 'forbidden', 'unsupported', 'too_large', 'unavailable'];

/** The types of file the host passes to the app, the most it passes (bytes) and the longest file name (contract v5.15). */
export const EMBED_TYPES = [
    'application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav',
    'image/png', 'image/jpeg', 'image/gif', 'image/webp',
];
export const EMBED_MAX_BYTES = 67108864;
const EMBED_MAX_NAME = 255;

/** Errors the host may answer an activity list request with (contract v5.11). */
export const ACTIVITIES_ERRORS = ['capability', 'unavailable'];

/** The modules a flow step may show: what the server lists and opens (contract v5.11). */
export const ACTIVITY_MODULES = ['resource', 'url', 'page', 'customcert'];

/** The longest name of an activity the host passes on (characters). */
export const MAX_ACTIVITY_NAME_LENGTH = 255;

/** A map id is a UUID; the host treats it as opaque text (contract v5.8). */
export const MAP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A step key: letters, digits, "_" and "-", at most 16 (contract v5.8). */
export const STEP_KEY_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;

/** The highest revision of a step the host accepts (contract v5.8). */
export const MAX_REVISION = 1000000;

/** Range of the aspect ratio (width / height) the app may prefer (contract v5.5). */
export const ASPECT_RATIO_RANGE = {min: 0.5, max: 4};

/** Maximum length of the untrusted error detail. */
export const MAX_DETAIL_LENGTH = 200;

/**
 * Whether a value is a plain JSON-like object (not null, array or class instance).
 *
 * @param {*} value
 * @returns {boolean}
 */
const isPlainObject = (value) => Object.prototype.toString.call(value) === '[object Object]';

/**
 * Reduces the untrusted error detail to a short single line of text.
 *
 * It is still untrusted: callers must only ever render it with textContent.
 *
 * @param {*} detail
 * @returns {string} Empty when there is no usable detail.
 */
const cleanDetail = (detail) => {
    if (typeof detail !== 'string') {
        return '';
    }
    // eslint-disable-next-line no-control-regex
    return detail.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, MAX_DETAIL_LENGTH);
};

/**
 * Whether a value is a positive integer course module id.
 *
 * @param {*} cmid
 * @returns {boolean}
 */
const MAX_TOUR_VERSION = 99;

/**
 * Whether a value is a version of the map tour the host may record.
 *
 * @param {*} version
 * @returns {boolean}
 */
const isTourVersion = (version) => Number.isSafeInteger(version) && version >= 1 && version <= MAX_TOUR_VERSION;

const isCmid = (cmid) => Number.isSafeInteger(cmid) && cmid > 0;

/**
 * Whether a value names a course or leaves the choice to the host.
 *
 * @param {*} courseId
 * @returns {boolean}
 */
const isCourseIdOrNull = (courseId) => courseId === null || isCmid(courseId);

/**
 * Whether a value is a group id: zero (everyone) or a positive integer.
 *
 * @param {*} groupId
 * @returns {boolean}
 */
const isGroupId = (groupId) => Number.isSafeInteger(groupId) && groupId >= 0;

/**
 * Whether a value is a map id.
 *
 * @param {*} mapId
 * @returns {boolean}
 */
const isMapId = (mapId) => typeof mapId === 'string' && MAP_ID_PATTERN.test(mapId);

/**
 * Whether a value is a step key.
 *
 * @param {*} stepKey
 * @returns {boolean}
 */
const isStepKey = (stepKey) => typeof stepKey === 'string' && STEP_KEY_PATTERN.test(stepKey);

/**
 * Whether a value is a revision in the accepted range.
 *
 * @param {*} revision
 * @returns {boolean}
 */
const isRevision = (revision) => Number.isSafeInteger(revision) && revision >= 0 && revision <= MAX_REVISION;

/**
 * What to keep of each message type the app may send, or null when its fields are not well formed.
 * Fields the app adds beyond these are dropped.
 */
const APP_MESSAGE_PARSERS = {
    [MESSAGE.EMBED_READY]: (data) => ({type: data.type}),
    [MESSAGE.REQUEST_STATE]: (data) => ({type: data.type}),
    [MESSAGE.REQUEST_LAUNCH]: (data) => ({type: data.type}),
    [MESSAGE.OPEN_ACTIVITY]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    [MESSAGE.OPEN_ACTIVITY_SETTINGS]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    [MESSAGE.REQUEST_FULLSCREEN]: (data) => typeof data.on === 'boolean' ? {type: data.type, on: data.on} : null,
    [MESSAGE.REQUEST_STATS]: (data) => {
        const groupId = data.groupId ?? 0;
        return data.groupId !== null && isGroupId(groupId) ? {type: data.type, groupId} : null;
    },
    [MESSAGE.REQUEST_FLOW_PROGRESS]: (data) => isMapId(data.mapId) ? {type: data.type, mapId: data.mapId} : null,
    [MESSAGE.FLOW_STEP_DONE]: (data) => isMapId(data.mapId) && isStepKey(data.stepKey) && isRevision(data.revision) &&
        FLOW_METHODS.includes(data.method) ?
        {type: data.type, mapId: data.mapId, stepKey: data.stepKey, revision: data.revision, method: data.method} : null,
    [MESSAGE.REQUEST_QUIZ_RESULT]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    [MESSAGE.FLOW_RESET]: (data) => isMapId(data.mapId) ? {type: data.type, mapId: data.mapId} : null,
    // Contract v5.18: a course id or null (the site's chain of levels says which), never an address.
    [MESSAGE.REQUEST_NEXT_LEVEL]: (data) => isCourseIdOrNull(data.courseId) ?
        {type: data.type, courseId: data.courseId} : null,
    [MESSAGE.OPEN_NEXT_LEVEL]: (data) => isCourseIdOrNull(data.courseId) ? {type: data.type, courseId: data.courseId} : null,
    // No fields at all (contract v5.10): the address of the tutor is never the app's to give.
    [MESSAGE.TUTOR_OPEN]: (data) => ({type: data.type}),
    // Contract v5.14: no fields; Brujula is the site's, and the host decides whether it is there.
    [MESSAGE.BRUJULA_OPEN]: (data) => ({type: data.type}),
    [MESSAGE.SET_DISPLAY_PREFS]: (data) => ['font-up', 'font-down', 'contrast'].includes(data.action) ?
        {type: data.type, action: data.action} : null,
    [MESSAGE.TOUR_DONE]: (data) => isTourVersion(data.version) ? {type: data.type, version: data.version} : null,
    // Contract v5.11: no fields on the list request; the activity is only ever named by its id, never by an address.
    [MESSAGE.REQUEST_ACTIVITIES]: (data) => ({type: data.type}),
    [MESSAGE.ACTIVITY_OPEN]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    // Contract v5.15: the id and nothing else, as for activity-open. The file's address is never the app's to give.
    [MESSAGE.ACTIVITY_EMBED]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    [MESSAGE.ACTIVITY_EMBED_DONE]: (data) => isCmid(data.cmid) ? {type: data.type, cmid: data.cmid} : null,
    [MESSAGE.ERROR]: (data) => ERROR_CODES.includes(data.code)
        ? {type: data.type, code: data.code, detail: cleanDetail(data.detail)}
        : null,
    [MESSAGE.NO_CONTENT]: (data) => NO_CONTENT_REASONS.includes(data.reason) ? {type: data.type, reason: data.reason} : null,
    [MESSAGE.PREFERRED_SIZE]: (data) => Number.isFinite(data.aspectRatio) &&
        data.aspectRatio >= ASPECT_RATIO_RANGE.min && data.aspectRatio <= ASPECT_RATIO_RANGE.max ?
        {type: data.type, aspectRatio: data.aspectRatio} : null,
};

/**
 * Validates a message event coming from the app.
 *
 * The event is accepted only when it comes from the expected origin AND from
 * the iframe's own window, carries protocol version 1, and has a known type
 * with well-formed fields. Anything else is ignored.
 *
 * @param {{origin: string, source: *, data: *}} event The message event.
 * @param {{appOrigin: string, frameWindow: *}} expected Expected sender.
 * @returns {?{type: string}} Clean message (type plus its validated fields), or null.
 */
export const parseAppMessage = (event, {appOrigin, frameWindow}) => {
    if (!event || !frameWindow || event.origin !== appOrigin || event.source !== frameWindow) {
        return null;
    }
    const data = event.data;
    if (!isPlainObject(data) || data.v !== PROTOCOL_VERSION || typeof data.type !== 'string') {
        return null;
    }
    // Own keys only: a type such as "constructor" must not find a parser on the prototype.
    return Object.hasOwn(APP_MESSAGE_PARSERS, data.type) ? APP_MESSAGE_PARSERS[data.type](data) : null;
};

/**
 * The text size and contrast the site's accessibility menu shows.
 *
 * @param {{fontScale: number, contrast: boolean}} prefs
 * @param {boolean} [hostBar] Whether the site's own bar stays in sight in full screen, so the app draws none.
 * @returns {Object}
 */
export const hostDisplayPrefs = ({fontScale, contrast}, hostBar = false) =>
    ({type: MESSAGE.HOST_DISPLAY_PREFS, v: PROTOCOL_VERSION, fontScale, contrast, ...(hostBar && {hostBar: true})});

/**
 * The host-init message.
 *
 * `capabilities` (contract v5.10) lists what the host can do for the app, and only names the features that are on: an
 * app that does not know the field ignores it, and one that finds a feature missing must not offer it.
 * `preferences` (contract v5.14) carries what the host remembers for the user: `mapTour`, the version of the guided tour
 * they last finished or skipped (0 when never).
 *
 * `userName` and `courseCompletedAt` (contract v5.16) are what the passport stamp prints; the app never sends them on.
 *
 * @param {{mode: string, locale: string, courseId: number, courseName: string, userName?: string,
 *     courseCompletedAt?: ?string, assertion: string, state: Object, capabilities?: Object}} init
 * @returns {Object}
 */
export const hostInit = ({
    mode, locale, courseId, courseName, userName = '', courseCompletedAt = null, assertion, state, capabilities = {},
    preferences = {},
}) => ({
    type: MESSAGE.HOST_INIT,
    v: PROTOCOL_VERSION,
    mode,
    locale,
    courseId,
    courseName,
    userName,
    courseCompletedAt,
    assertion,
    state,
    capabilities,
    preferences,
});

/**
 * The host-state message.
 *
 * @param {Object} state CourseState.
 * @returns {Object}
 */
export const hostState = (state) => ({type: MESSAGE.HOST_STATE, v: PROTOCOL_VERSION, state});

/**
 * The host-launch message.
 *
 * @param {string} assertion Signed launch assertion.
 * @returns {Object}
 */
export const hostLaunch = (assertion) => ({type: MESSAGE.HOST_LAUNCH, v: PROTOCOL_VERSION, assertion});

/**
 * The host-fullscreen message: the host's actual fullscreen state.
 *
 * @param {boolean} on
 * @returns {Object}
 */
export const hostFullscreen = (on) => ({type: MESSAGE.HOST_FULLSCREEN, v: PROTOCOL_VERSION, on});

/**
 * The host-stats message with the aggregated completion counts the app asked for.
 *
 * @param {Object} stats CourseStats: counts only, never who.
 * @returns {Object}
 */
export const hostStats = (stats) => ({type: MESSAGE.HOST_STATS, v: PROTOCOL_VERSION, stats});

/**
 * The host-stats message when there are no counts to give.
 *
 * @param {string} error One of STATS_ERRORS.
 * @returns {Object}
 */
export const hostStatsError = (error) => ({type: MESSAGE.HOST_STATS, v: PROTOCOL_VERSION, error});

/**
 * The host-overlay message: the host opened or closed an overlay above the app.
 *
 * @param {boolean} open
 * @returns {Object}
 */
export const hostOverlay = (open) => ({type: MESSAGE.HOST_OVERLAY, v: PROTOCOL_VERSION, open});

/**
 * The host-flow-progress message: the current user's own progress on a map.
 *
 * It is built field by field from what Moodle answered, so nothing else that comes back can reach the app.
 *
 * @param {string} mapId The map the app asked about.
 * @param {Object} reply What format_rumbos_get_flow_progress (or the write or the reset) returned.
 * @returns {?Object} Null when the reply is not well formed.
 */
export const hostFlowProgress = (mapId, reply) => {
    const threshold = reply?.config?.quizThreshold;
    if (!Array.isArray(reply?.items) || typeof reply.persistent !== 'boolean' ||
            !Number.isInteger(threshold) || threshold < 0 || threshold > 100) {
        return null;
    }
    const items = [];
    for (const item of reply.items) {
        if (!isStepKey(item?.stepKey) || !isRevision(item.revision) || !FLOW_METHODS.includes(item.method) ||
                typeof item.completedAt !== 'string') {
            return null;
        }
        items.push({stepKey: item.stepKey, revision: item.revision, method: item.method, completedAt: item.completedAt});
    }
    return {
        type: MESSAGE.HOST_FLOW_PROGRESS,
        v: PROTOCOL_VERSION,
        mapId,
        items,
        persistent: reply.persistent,
        config: {quizThreshold: threshold},
    };
};

/**
 * The host-flow-progress message when there is no progress to give.
 *
 * @param {string} mapId
 * @param {string} error One of FLOW_ERRORS.
 * @returns {Object}
 */
export const hostFlowProgressError = (mapId, error) => ({
    type: MESSAGE.HOST_FLOW_PROGRESS,
    v: PROTOCOL_VERSION,
    mapId,
    error: FLOW_ERRORS.includes(error) ? error : 'unavailable',
});

/**
 * Whether a value is a finite number or null.
 *
 * @param {*} value
 * @returns {boolean}
 */
const isNumberOrNull = (value) => value === null || (typeof value === 'number' && Number.isFinite(value));

/**
 * The fields of contract v5.9 that say why a quiz result is what it is.
 *
 * They are all or none: a result without them, or with any of them malformed, is passed on in the v5.8 shape, so an
 * app that does not know them sees exactly what it always saw.
 *
 * @param {Object} result What format_rumbos_get_quiz_result returned.
 * @returns {Object} previewAttempts, canAttempt and reason, or an empty object.
 */
const quizExplanation = (result) => {
    if (!Number.isSafeInteger(result.previewAttempts) || result.previewAttempts < 0 ||
            typeof result.canAttempt !== 'boolean' || !QUIZ_REASONS.includes(result.reason)) {
        return {};
    }
    return {previewAttempts: result.previewAttempts, canAttempt: result.canAttempt, reason: result.reason};
};

/**
 * The host-quiz-result message: the current user's own result in a quiz.
 *
 * @param {number} cmid The quiz the app asked about.
 * @param {Object} result What format_rumbos_get_quiz_result returned.
 * @returns {?Object} Null when the result is not well formed.
 */
export const hostQuizResult = (cmid, result) => {
    const counts = [result?.attempts, result?.finishedAttempts];
    if (!counts.every((count) => Number.isSafeInteger(count) && count >= 0) ||
            typeof result.inProgress !== 'boolean' || typeof result.pendingGrading !== 'boolean' ||
            !isNumberOrNull(result.percent) || !(result.passedThreshold === null || typeof result.passedThreshold === 'boolean')) {
        return null;
    }
    return {
        type: MESSAGE.HOST_QUIZ_RESULT,
        v: PROTOCOL_VERSION,
        cmid,
        result: {
            attempts: result.attempts,
            finishedAttempts: result.finishedAttempts,
            inProgress: result.inProgress,
            percent: result.percent,
            pendingGrading: result.pendingGrading,
            passedThreshold: result.passedThreshold,
            ...quizExplanation(result),
        },
    };
};

/**
 * The host-quiz-result message when there is no result to give.
 *
 * @param {number} cmid
 * @param {string} error One of QUIZ_ERRORS.
 * @returns {Object}
 */
export const hostQuizResultError = (cmid, error) => ({
    type: MESSAGE.HOST_QUIZ_RESULT,
    v: PROTOCOL_VERSION,
    cmid,
    error: QUIZ_ERRORS.includes(error) ? error : 'unavailable',
});

/**
 * The host-next-level message: whether the user can go on to the next level, and its name (contract v5.18).
 *
 * The address never travels: the app asks the host to go there.
 *
 * @param {?number} courseId The course the app asked about, as it asked.
 * @param {?Object} reply What format_rumbos_get_next_level returned; null when it failed.
 * @returns {Object}
 */
export const hostNextLevel = (courseId, reply) => {
    const available = reply?.available === true && typeof reply.name === 'string' && reply.name !== '';
    return {
        type: MESSAGE.HOST_NEXT_LEVEL,
        v: PROTOCOL_VERSION,
        courseId,
        available,
        name: available ? reply.name : '',
    };
};

/**
 * The message that tells the app the tutor overlay has closed (contract v5.10).
 *
 * @returns {Object}
 */
export const hostTutorClosed = () => ({type: MESSAGE.TUTOR_CLOSED, v: PROTOCOL_VERSION});

/**
 * The message that tells the app the Brujula chat panel was minimized (contract v5.14).
 *
 * @returns {Object}
 */
export const hostBrujulaClosed = () => ({type: MESSAGE.BRUJULA_CLOSED, v: PROTOCOL_VERSION});

/**
 * The host-activities message: the activities of the course a flow step may show (contract v5.11).
 *
 * It is built field by field from what Moodle answered, and carries no address of any kind.
 *
 * @param {Object} reply What format_rumbos_list_flow_activities returned.
 * @returns {?Object} Null when the reply is not well formed.
 */
export const hostActivities = (reply) => {
    if (!Array.isArray(reply?.items)) {
        return null;
    }
    const items = [];
    for (const item of reply.items) {
        if (!isCmid(item?.cmid) || typeof item.name !== 'string' || item.name.length > MAX_ACTIVITY_NAME_LENGTH ||
                !ACTIVITY_MODULES.includes(item.modname) || typeof item.visible !== 'boolean') {
            return null;
        }
        items.push({cmid: item.cmid, name: item.name, modname: item.modname, visible: item.visible});
    }
    return {type: MESSAGE.HOST_ACTIVITIES, v: PROTOCOL_VERSION, items};
};

/**
 * The host-activities message when there is no list to give.
 *
 * @param {string} error One of ACTIVITIES_ERRORS.
 * @returns {Object}
 */
export const hostActivitiesError = (error) => ({
    type: MESSAGE.HOST_ACTIVITIES,
    v: PROTOCOL_VERSION,
    error: ACTIVITIES_ERRORS.includes(error) ? error : 'unavailable',
});

/**
 * The message that tells the app an activity opened in the overlay (contract v5.11).
 *
 * @param {number} cmid
 * @returns {Object}
 */
export const hostActivityOpened = (cmid) => ({type: MESSAGE.HOST_ACTIVITY_OPENED, v: PROTOCOL_VERSION, cmid});

/**
 * The message that tells the app an activity could not be opened (contract v5.11).
 *
 * @param {number} cmid
 * @param {string} reason One of ACTIVITY_OPEN_REASONS; anything else is "not_found".
 * @returns {Object}
 */
export const hostActivityOpenFailed = (cmid, reason) => ({
    type: MESSAGE.HOST_ACTIVITY_OPEN_FAILED,
    v: PROTOCOL_VERSION,
    cmid,
    reason: ACTIVITY_OPEN_REASONS.includes(reason) ? reason : 'not_found',
});

/**
 * The message that tells the app the overlay of an activity closed (contract v5.11).
 *
 * @param {number} cmid
 * @returns {Object}
 */
export const hostActivityClosed = (cmid) => ({type: MESSAGE.HOST_ACTIVITY_CLOSED, v: PROTOCOL_VERSION, cmid});

/**
 * The message that gives the app the file of an activity to show inside its own page (contract v5.15).
 *
 * The bytes travel as an ArrayBuffer the host transfers (see embedTransfer); the app checks the type, the size and the
 * content again. Nothing else about the file or the site is sent: no address.
 *
 * @param {number} cmid
 * @param {{type: string, name: string, data: ArrayBuffer}} file
 * @returns {?Object} Null when the file is not one that may be passed.
 */
export const hostActivityEmbedded = (cmid, {type, name, data}) => {
    if (!isCmid(cmid) || !EMBED_TYPES.includes(type) || !(data instanceof ArrayBuffer) ||
            data.byteLength === 0 || data.byteLength > EMBED_MAX_BYTES) {
        return null;
    }
    return {
        type: MESSAGE.HOST_ACTIVITY_EMBEDDED,
        v: PROTOCOL_VERSION,
        cmid,
        fileType: type,
        // The control characters are the point: a file name never carries them into the app.
        // eslint-disable-next-line no-control-regex
        name: String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, EMBED_MAX_NAME),
        data,
    };
};

/**
 * Whether a type is one the host passes to the app (contract v5.15).
 *
 * @param {string} type
 * @returns {boolean}
 */
export const isEmbedType = (type) => EMBED_TYPES.includes(type);

/**
 * The reason to give the app for a refusal of the embed page, from its HTTP status (contract v5.15).
 *
 * @param {number} status
 * @returns {string} One of ACTIVITY_EMBED_REASONS.
 */
export const embedReasonForStatus = (status) => ({
    '403': 'forbidden',
    '404': 'not_found',
    '413': 'too_large',
    '415': 'unsupported',
}[status] ?? 'unavailable');

/**
 * The list of objects to hand to postMessage as transferred, so the bytes are moved and not copied.
 *
 * @param {?Object} message What hostActivityEmbedded returned.
 * @returns {ArrayBuffer[]}
 */
export const embedTransfer = (message) => message?.data instanceof ArrayBuffer ? [message.data] : [];

/**
 * The message that tells the app the file of an activity cannot be shown inside its page (contract v5.15).
 *
 * @param {number} cmid
 * @param {string} reason One of ACTIVITY_EMBED_REASONS; anything else is "unavailable".
 * @returns {Object}
 */
export const hostActivityEmbedFailed = (cmid, reason) => ({
    type: MESSAGE.HOST_ACTIVITY_EMBED_FAILED,
    v: PROTOCOL_VERSION,
    cmid,
    reason: ACTIVITY_EMBED_REASONS.includes(reason) ? reason : 'unavailable',
});

/** Why the host suspends the app (contract v5.13). Only one reason exists; a new one is a contract change. */
export const SUSPEND_REASONS = ['activity'];

/**
 * The message that tells the app the host took it off the screen, so it can stop its render loop, timers, animations,
 * music and video and free what it holds (contract v5.13). Informational: the host does not wait for an answer.
 *
 * @param {string} reason One of SUSPEND_REASONS.
 * @returns {Object}
 */
export const hostSuspend = (reason = 'activity') => ({
    type: MESSAGE.HOST_SUSPEND,
    v: PROTOCOL_VERSION,
    reason: SUSPEND_REASONS.includes(reason) ? reason : 'activity',
});

/**
 * The message that tells the app it is on the screen again (contract v5.13): start what was stopped, keep the view.
 *
 * @returns {Object}
 */
export const hostResume = () => ({type: MESSAGE.HOST_RESUME, v: PROTOCOL_VERSION});

/**
 * What the host can do for the app, for host-init (contract v5.10 and v5.11): only the features that are on.
 *
 * @param {{tutor: boolean, canEdit: boolean, brujula?: boolean, embed?: boolean}} features Whether the tutor is configured,
 *     whether the user may edit the map, whether the Brujula assistant is on the page (contract v5.14) and whether the
 *     host can give the app the file of an activity to show inside its page (contract v5.15).
 * @returns {Object} Never has a key set to false: an absent key means off.
 */
export const hostCapabilities = ({tutor, canEdit, brujula = false, embed = false}) => ({
    ...(tutor ? {tutor: true} : {}),
    ...(brujula ? {brujula: true} : {}),
    tour: true,
    ...(canEdit ? {activities: true} : {}),
    activity: true,
    ...(embed ? {embed: true} : {}),
    suspend: true,
    nextLevel: true,
});

/**
 * Path of the Moodle site without a trailing slash ("" for a site at the root of its host).
 *
 * @param {URL} root The wwwroot URL.
 * @returns {string}
 */
const rootPath = (root) => root.pathname.replace(/\/+$/, '');

/**
 * Decides how to open an activity, using ONLY the host's own last state.
 *
 * The app never supplies URLs. The cmid must be in the state, the activity must
 * be openable (not restricted, with a URL) and the URL must be a Moodle URL:
 *  - "popup": same origin as this page and under {wwwroot}/mod/, and the module
 *    is not in the new-tab list.
 *  - "tab": any other URL under the Moodle site (a module that works poorly in a
 *    frame, or a page that is not an activity).
 *  - null: not a Moodle URL at all, so it is not opened.
 *
 * @param {?{activities: Array}} state Last CourseState received from Moodle.
 * @param {number} cmid Course module id requested by the app.
 * @param {{siteOrigin: string, wwwroot: string, newTabModules: string[]}} site Where the page is running.
 * @returns {?{target: string, url: string, title: string, modname: string}} What to open, or null when it must not be opened.
 */
export const resolveActivityTarget = (state, cmid, {siteOrigin, wwwroot, newTabModules}) => {
    const activity = state?.activities?.find((candidate) => candidate.cmid === cmid);
    if (!activity || activity.availability === 'restricted' || typeof activity.url !== 'string') {
        return null;
    }
    try {
        const root = new URL(wwwroot);
        const url = new URL(activity.url, siteOrigin);
        const base = rootPath(root);
        if (!['http:', 'https:'].includes(url.protocol) || url.origin !== root.origin ||
                (url.pathname !== base && !url.pathname.startsWith(`${base}/`))) {
            return null;
        }
        const inMod = url.origin === siteOrigin && url.pathname.startsWith(`${base}/mod/`);
        const popup = inMod && !newTabModules.includes(activity.modname);
        return {
            target: popup ? 'popup' : 'tab',
            url: url.href,
            title: String(activity.name ?? ''),
            modname: String(activity.modname ?? ''),
        };
    } catch (error) {
        return null;
    }
};

/**
 * Whether the host's last state lists an activity.
 *
 * It is the only thing the host needs to know about an activity before asking Moodle for its settings page:
 * unlike opening an activity, configuring it does not depend on the activity being available to the user.
 *
 * @param {?{activities: Array}} state Last CourseState received from Moodle.
 * @param {number} cmid Course module id requested by the app.
 * @returns {boolean}
 */
export const hasActivity = (state, cmid) => Array.isArray(state?.activities) &&
    state.activities.some((candidate) => candidate.cmid === cmid);

/**
 * Whether an address is the activity settings page of this Moodle site, the only kind the host opens for the editor.
 *
 * Moodle builds the address; this is a second check on what came back, so a wrong answer can never send
 * the editor to another site or another page.
 *
 * @param {string} href
 * @param {{wwwroot: string}} site
 * @returns {?string} The normalised address, or null when it must not be opened.
 */
export const resolveSettingsUrl = (href, {wwwroot}) => {
    try {
        const root = new URL(wwwroot);
        const url = new URL(href);
        const isSettingsPage = url.pathname === `${rootPath(root)}/course/modedit.php` &&
            /^[1-9]\d*$/.test(url.searchParams.get('update') ?? '');
        return ['http:', 'https:'].includes(url.protocol) && url.origin === root.origin && isSettingsPage ? url.href : null;
    } catch (error) {
        return null;
    }
};

/**
 * Whether a URL is the view page of a course (where "Continue" and "Back to course" lead).
 *
 * @param {string} href
 * @param {{wwwroot: string, courseId: number}} site
 * @returns {boolean}
 */
export const isCourseViewUrl = (href, {wwwroot, courseId}) => {
    try {
        const root = new URL(wwwroot);
        const url = new URL(href);
        return url.origin === root.origin &&
            url.pathname === `${rootPath(root)}/course/view.php` &&
            url.searchParams.get('id') === String(courseId);
    } catch (error) {
        return false;
    }
};

/**
 * Validates a message sent by the activity page inside the popup.
 *
 * @param {{origin: string, source: *, data: *}} event
 * @param {{siteOrigin: string, frameWindow: *}} expected The popup frame's own window on this site.
 * @returns {?string} The message type, or null when the event must be ignored.
 */
export const parsePopupMessage = (event, {siteOrigin, frameWindow}) => {
    if (!event || !frameWindow || event.origin !== siteOrigin || event.source !== frameWindow) {
        return null;
    }
    const data = event.data;
    if (!isPlainObject(data) || data.v !== PROTOCOL_VERSION || !Object.values(POPUP_MESSAGE).includes(data.type)) {
        return null;
    }
    return data.type;
};

/**
 * Whether an address is one the host may frame as the tutor: https, on this page's own origin.
 *
 * The server checks the same when it stores the setting; this is a second check on what reached the page, so a
 * wrong value can never put another site (or a plain http page) in the overlay. Same origin is also what the
 * tutor's own X-Frame-Options: SAMEORIGIN requires.
 *
 * @param {*} href
 * @param {{siteOrigin: string}} site Where the page is running.
 * @returns {?string} The normalised address, or null when it must not be framed.
 */
export const resolveTutorUrl = (href, {siteOrigin}) => {
    if (typeof href !== 'string' || href === '') {
        return null;
    }
    try {
        const url = new URL(href);
        return url.protocol === 'https:' && url.origin === siteOrigin && !url.username && !url.password ? url.href : null;
    } catch (error) {
        return null;
    }
};

/**
 * Whether an address Moodle answered for an activity of a flow step is one the host may frame in the overlay.
 *
 * Moodle builds the address from the course module; this is a second check on what came back, so a wrong answer can
 * never put another site in the overlay. It must be on this page's own origin and be either the view page of one of
 * the allowed modules or the plugin's own inline page for a file.
 *
 * @param {*} href
 * @param {{siteOrigin: string, wwwroot: string}} site Where the page is running.
 * @returns {?string} The normalised address, or null when it must not be framed.
 */
export const resolveFlowActivityUrl = (href, {siteOrigin, wwwroot}) => {
    if (typeof href !== 'string' || href === '') {
        return null;
    }
    try {
        const root = new URL(wwwroot);
        const url = new URL(href);
        const base = rootPath(root);
        const allowed = [...ACTIVITY_MODULES.map((module) => `${base}/mod/${module}/view.php`),
            `${base}/course/format/rumbos/resource.php`];
        const ok = url.protocol === 'https:' || url.protocol === 'http:';
        return ok && url.origin === siteOrigin && url.origin === root.origin && !url.username && !url.password &&
            allowed.includes(url.pathname) && /^[1-9]\d*$/.test(url.searchParams.get('id') ?? '') ? url.href : null;
    } catch (error) {
        return null;
    }
};
