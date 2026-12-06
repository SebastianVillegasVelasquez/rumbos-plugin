// The host page of the browser tests. It uses the REAL popup.js, focus.js, focus_mode.js, protocol.js and styles.css,
// and wires them as amd/src/host.js does: open -> popup, overlay and activity messages, then focus.open();
// close -> popup.close(), focus.exit(), the refreshed state, the messages, then focus.settle().
// host.js itself needs Moodle (core/ajax and others), so it is not loaded here.
import ActivityPopup from 'format_rumbos/popup';
import * as protocol from 'format_rumbos/protocol';

// RUMBOS_SRC_ROOT may point at a checkout from before the focus mode (see server.mjs): then there is no focus module,
// and the page behaves as the host did, which is how the report of the map showing over an activity is reproduced.
const focusModule = await import('format_rumbos/focus').catch(() => null);
const noFocus = {prepare: () => {}, phase: 'map', mapAllowed: true, open: () => false, exit: () => ({ok: false}), settle: () => false, noteLoaded: () => {}};

const params = new URLSearchParams(location.search);
const frame = document.querySelector('iframe.format-rumbos-frame');
const sent = [];
const send = (message) => {
    sent.push(message.type);
    frame.contentWindow?.postMessage(message, location.origin);
};

let popup = null;
let refreshMs = Number(params.get('refreshMs') ?? 20);
let closing = false;

const focus = focusModule ? focusModule.createFocus({
    frame,
    onSuspend: () => send(protocol.hostSuspend('activity')),
    onResume: () => send(protocol.hostResume()),
    onBack: () => closeActivity('back'),
    onLoadTimeout: () => closeActivity('loadfail'),
    isOverlayOpen: () => Boolean(popup?.isOpen),
    loadTimeoutMs: Number(params.get('loadTimeoutMs') ?? 60000),
    watchdogMs: Number(params.get('watchdogMs') ?? 1000),
    closingLimitMs: Number(params.get('closingLimitMs') ?? 8000),
}) : noFocus;

const makePopup = () => new ActivityPopup({
    frameName: 'rumbos-popup',
    backLabel: 'Back to the map',
    frameTitle: (title) => title,
    onClose: () => closeActivity('close'),
    onLoad: () => focus.noteLoaded(),
});

/**
 * @param {number} cmid
 * @param {string} [url]
 */
const openActivity = (cmid, url = '/harness/activity.html') => {
    popup ??= makePopup();
    if (popup.isOpen) {
        return;
    }
    focus.prepare?.();
    popup.open(url, 'Activity', frame, document.body, {headerSelector: params.get('header') === '1' ? '#site-header' : ''});
    send({type: 'rumbos:host-overlay', v: 1, open: true});
    focus.open(cmid);
};

/**
 * @param {string} reason
 * @returns {Promise}
 */
const closeActivity = async(reason) => {
    if (!popup?.isOpen || closing) {
        return;
    }
    closing = true;
    popup.close();
    focus.exit(reason);
    // The refreshed state read: the map stays out meanwhile.
    await new Promise((resolve) => setTimeout(resolve, refreshMs));
    send({type: 'rumbos:host-overlay', v: 1, open: false});
    closing = false;
    focus.settle();
};

// The messages of the activity page inside the popup, as host.js reads them.
window.addEventListener('message', (event) => {
    if (event.data?.type === 'rumbos:popup-leave') {
        closeActivity('finish');
    }
});

window.rumbosHarness = {
    ready: true,
    sent,
    focus,
    get popup() {
        return popup;
    },
    openActivity,
    closeActivity,
    setRefreshMs: (ms) => {
        refreshMs = ms;
    },
};
