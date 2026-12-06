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
 * Unit tests for the record of the open activity and for the close that tells the app (contract v5.12).
 * Run with `pnpm test`.
 *
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {createActivitySession, finishActivityClose, settleWithin} from '../../amd/src/activity_session.js';

/**
 * A close with recorded effects. The exit paths of the host (Back, Escape, SCORM exit, the package leaving for the
 * course page) all end in one close that takes the id out of the session and runs this, so each path is a call.
 *
 * @param {Object} over What to replace in the parameters.
 * @returns {{params: Object, calls: Array}}
 */
const closeWith = (over = {}) => {
    const calls = [];
    const params = {
        cmid: 41,
        refresh: () => Promise.resolve({courseState: 'x'}),
        onState: () => calls.push('state'),
        overlayClosed: () => calls.push('overlay-closed'),
        stillCurrent: () => true,
        activityClosed: (cmid) => calls.push(`closed:${cmid}`),
        log: (text) => calls.push(`log:${text}`),
        ...over,
    };
    return {params, calls};
};

describe('the record of the open activity', () => {
    it('is empty at first and holds the id it was given', () => {
        const session = createActivitySession();
        assert.equal(session.isOpen, false);
        assert.equal(session.cmid, null);
        assert.equal(session.begin(41), true);
        assert.equal(session.isOpen, true);
        assert.equal(session.cmid, 41);
    });

    it('lets the id out once: a second way out of the same open gets nothing', () => {
        const session = createActivitySession();
        session.begin(41);
        assert.equal(session.end(), 41);
        assert.equal(session.end(), null);
        assert.equal(session.isOpen, false);
    });

    it('keeps the first activity when a second one is begun', () => {
        const session = createActivitySession();
        session.begin(41);
        assert.equal(session.begin(42), false);
        assert.equal(session.end(), 41);
    });

    it('can be used again after a close, with the new id', () => {
        const session = createActivitySession();
        session.begin(41);
        session.end();
        assert.equal(session.begin(42), true);
        assert.equal(session.end(), 42);
    });

    it('refuses what is not a course module id', () => {
        const session = createActivitySession();
        for (const bad of [0, -1, 1.5, '7', null, undefined, NaN]) {
            assert.equal(session.begin(bad), false, String(bad));
        }
        assert.equal(session.isOpen, false);
    });
});

describe('the close that tells the app', () => {
    it('gives the state, ends the overlay and then says the activity closed, with the id it opened with', async() => {
        const {params, calls} = closeWith();
        await finishActivityClose(params);
        assert.deepEqual(calls, ['state', 'overlay-closed', 'closed:41']);
    });

    for (const path of ['the Back button', 'Escape', 'a SCORM exit', 'the package leaving for the course page']) {
        it(`sends it once when the way out is ${path}, even if two ways out fire together`, async() => {
            const session = createActivitySession();
            session.begin(41);
            const {params, calls} = closeWith();
            const close = () => finishActivityClose({...params, cmid: session.end()});
            await Promise.all([close(), close()]);
            assert.equal(calls.filter((call) => call.startsWith('closed:')).length, 1);
            assert.ok(calls.includes('closed:41'));
        });
    }

    it('says nothing about an activity when none was recorded', async() => {
        const {params, calls} = closeWith({cmid: null});
        await finishActivityClose(params);
        assert.deepEqual(calls, ['state', 'overlay-closed']);
    });

    it('still says it when the read of the state fails', async() => {
        const {params, calls} = closeWith({refresh: () => Promise.reject(new Error('backend down'))});
        await finishActivityClose(params);
        assert.deepEqual(calls, ['log:the state after closing was not read (error)', 'overlay-closed', 'closed:41']);
    });

    it('still says it when the read throws at once', async() => {
        const {params, calls} = closeWith({refresh: () => {
            throw new Error('boom');
        }});
        await finishActivityClose(params);
        assert.deepEqual(calls.slice(-2), ['overlay-closed', 'closed:41']);
    });

    it('still says it when using the state throws', async() => {
        const {params, calls} = closeWith({onState: () => {
            throw new Error('bad state');
        }});
        await finishActivityClose(params);
        assert.deepEqual(calls.slice(-2), ['overlay-closed', 'closed:41']);
    });

    it('does not wait for ever on a read that never answers', async() => {
        const {params, calls} = closeWith({refresh: () => new Promise(() => {}), waitMs: 20});
        await finishActivityClose(params);
        assert.deepEqual(calls, ['log:the state after closing was not read (timeout)', 'overlay-closed', 'closed:41']);
    });

    it('leaves the overlay flag to the newer overlay but still says the activity closed', async() => {
        const {params, calls} = closeWith({stillCurrent: () => false});
        await finishActivityClose(params);
        assert.deepEqual(calls, ['state', 'closed:41']);
    });
});

describe('what is done last', () => {
    it('is called after the messages, once', async() => {
        const {params, calls} = closeWith({settled: () => calls.push('settled')});
        await finishActivityClose(params);
        assert.deepEqual(calls, ['state', 'overlay-closed', 'closed:41', 'settled']);
    });

    it('is called when the read of the state fails or never answers', async() => {
        for (const refresh of [() => Promise.reject(new Error('x')), () => new Promise(() => {})]) {
            const {params, calls} = closeWith({refresh, waitMs: 20, settled: () => calls.push('settled')});
            await finishActivityClose(params);
            assert.equal(calls.at(-1), 'settled');
        }
    });

    it('is called even when a message fails to be sent', async() => {
        const {params, calls} = closeWith({
            settled: () => calls.push('settled'),
            overlayClosed: () => {
                throw new Error('frame gone');
            },
        });
        await assert.rejects(finishActivityClose(params), /frame gone/);
        assert.equal(calls.at(-1), 'settled');
    });
});

describe('waiting for a promise within a limit', () => {
    it('gives the value when it comes in time', async() => {
        assert.deepEqual(await settleWithin(Promise.resolve(5), 1000), {ok: true, value: 5, reason: ''});
    });

    it('reports an error as a result and does not throw', async() => {
        const result = await settleWithin(Promise.reject(new Error('x')), 1000);
        assert.equal(result.ok, false);
        assert.equal(result.reason, 'error');
    });

    it('reports a timeout, and clears its timer when the promise wins', async() => {
        assert.equal((await settleWithin(new Promise(() => {}), 10)).reason, 'timeout');
        const cleared = [];
        await settleWithin(Promise.resolve(1), 1000, {setTimer: () => 7, clearTimer: (id) => cleared.push(id)});
        assert.deepEqual(cleared, [7]);
    });
});
