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

import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
    MESSAGE, hostBrujulaClosed, hostCapabilities, hostInit, parseAppMessage,
} from '../../amd/src/protocol.js';

const APP = 'https://rumbos.example.com';
const frameWindow = {name: 'rumbos-frame'};
const expected = {appOrigin: APP, frameWindow};
const fromApp = (data, overrides = {}) => ({origin: APP, source: frameWindow, data, ...overrides});

describe('rumbos:brujula-open', () => {
    it('is accepted from the app and carries nothing', () => {
        const message = parseAppMessage(fromApp({type: 'rumbos:brujula-open', v: 1, url: 'https://evil.example'}), expected);
        assert.deepEqual(message, {type: MESSAGE.BRUJULA_OPEN});
    });

    it('is ignored from another origin or another window', () => {
        assert.equal(parseAppMessage(fromApp({type: 'rumbos:brujula-open', v: 1}, {origin: 'https://evil.example'}), expected), null);
        assert.equal(parseAppMessage(fromApp({type: 'rumbos:brujula-open', v: 1}, {source: {}}), expected), null);
    });
});

describe('rumbos:tour-done', () => {
    it('carries the version of the tour', () => {
        assert.deepEqual(parseAppMessage(fromApp({type: 'rumbos:tour-done', v: 1, version: 2, extra: 1}), expected),
            {type: MESSAGE.TOUR_DONE, version: 2});
    });

    it('refuses a version that is missing, not a whole number or out of range', () => {
        for (const version of [undefined, 0, -1, 100, 1.5, '2', null, NaN, Infinity]) {
            assert.equal(parseAppMessage(fromApp({type: 'rumbos:tour-done', v: 1, version}), expected), null, String(version));
        }
    });

    it('is ignored from another origin', () => {
        assert.equal(parseAppMessage(fromApp({type: 'rumbos:tour-done', v: 1, version: 1}, {origin: 'https://evil.example'}), expected), null);
    });
});

describe('capabilities and preferences in host-init', () => {
    it('always says the host remembers the tour, and never has a key set to false', () => {
        const capabilities = hostCapabilities({tutor: false, canEdit: false});
        assert.equal(capabilities.tour, true);
        assert.equal('brujula' in capabilities, false);
        assert.equal('tutor' in capabilities, false);
    });

    it('announces Brujula only when the page has it', () => {
        assert.equal(hostCapabilities({tutor: false, canEdit: false, brujula: true}).brujula, true);
    });

    it('carries the tour the user finished, and an empty object when none is given', () => {
        const base = {mode: 'student', locale: 'es', courseId: 1, courseName: 'C', assertion: 'a', state: {}};
        assert.deepEqual(hostInit({...base, preferences: {mapTour: 1}}).preferences, {mapTour: 1});
        assert.deepEqual(hostInit(base).preferences, {});
    });
});

describe('rumbos:host-brujula-closed', () => {
    it('has no fields', () => {
        assert.deepEqual(hostBrujulaClosed(), {type: 'rumbos:host-brujula-closed', v: 1});
    });
});
