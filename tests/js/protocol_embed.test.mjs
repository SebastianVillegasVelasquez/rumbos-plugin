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
    EMBED_MAX_BYTES,
    MESSAGE,
    embedReasonForStatus,
    embedTransfer,
    hostActivityEmbedFailed,
    hostActivityEmbedded,
    hostCapabilities,
    isEmbedType,
    parseAppMessage,
} from '../../amd/src/protocol.js';

const APP = 'https://rumbos.example.com';
const frameWindow = {name: 'rumbos-frame'};
const expected = {appOrigin: APP, frameWindow};
const fromApp = (data) => ({origin: APP, source: frameWindow, data});
const bytes = (length) => new ArrayBuffer(length);

describe('rumbos:activity-embed and rumbos:activity-embed-done (contract v5.15)', () => {
    for (const [type, constant] of [['rumbos:activity-embed', MESSAGE.ACTIVITY_EMBED],
        ['rumbos:activity-embed-done', MESSAGE.ACTIVITY_EMBED_DONE]]) {
        it(`${type} is accepted with a positive integer cmid and nothing else`, () => {
            assert.deepEqual(parseAppMessage(fromApp({type, v: 1, cmid: 42, url: 'https://evil.example', name: 'x'}), expected),
                {type: constant, cmid: 42});
        });

        it(`${type} is ignored without a valid cmid, and a message with only an address is ignored`, () => {
            for (const cmid of [0, -1, 1.5, '42', null, undefined, NaN, [], {}, true, 2 ** 60]) {
                assert.equal(parseAppMessage(fromApp({type, v: 1, cmid}), expected), null, String(cmid));
            }
            assert.equal(parseAppMessage(fromApp({type, v: 1, url: 'https://lms.example.com/pluginfile.php/1/x.pdf'}), expected), null);
        });

        it(`${type} is ignored from another origin or another window`, () => {
            const data = {type, v: 1, cmid: 42};
            assert.equal(parseAppMessage({origin: 'https://evil.example', source: frameWindow, data}, expected), null);
            assert.equal(parseAppMessage({origin: APP, source: {name: 'other'}, data}, expected), null);
        });
    }
});

describe('rumbos:host-activity-embedded', () => {
    const file = {type: 'application/pdf', name: 'Cartilla.pdf', data: bytes(8)};

    it('carries the type, the name and the bytes, and no address', () => {
        const message = hostActivityEmbedded(42, file);
        assert.deepEqual(Object.keys(message).sort(), ['cmid', 'data', 'fileType', 'name', 'type', 'v']);
        assert.equal(message.type, MESSAGE.HOST_ACTIVITY_EMBEDDED);
        assert.equal(message.v, 1);
        assert.equal(message.cmid, 42);
        assert.equal(message.fileType, 'application/pdf');
        assert.equal(message.name, 'Cartilla.pdf');
        assert.equal(message.data, file.data);
    });

    it('is not made for a type that is not on the list, an empty file or one over the limit', () => {
        for (const type of ['text/html', 'image/svg+xml', 'application/x-msdownload', 'audio/x-unknown', '', undefined]) {
            assert.equal(hostActivityEmbedded(42, {...file, type}), null, String(type));
        }
        assert.equal(hostActivityEmbedded(42, {...file, data: bytes(0)}), null);
        assert.equal(hostActivityEmbedded(42, {...file, data: bytes(EMBED_MAX_BYTES + 1)}), null);
        assert.notEqual(hostActivityEmbedded(42, {...file, data: bytes(EMBED_MAX_BYTES)}), null);
    });

    it('is not made for an id that is not a course module id, or for bytes that are not a buffer', () => {
        for (const cmid of [0, -1, 1.5, '42', null]) {
            assert.equal(hostActivityEmbedded(cmid, file), null, String(cmid));
        }
        assert.equal(hostActivityEmbedded(42, {...file, data: new Uint8Array(8)}), null);
        assert.equal(hostActivityEmbedded(42, {...file, data: 'JVBERi0='}), null);
    });

    it('strips control characters from the name and bounds its length', () => {
        assert.equal(hostActivityEmbedded(42, {...file, name: 'a\u0000b\nc\u007f.pdf'}).name, 'abc.pdf');
        assert.equal(hostActivityEmbedded(42, {...file, name: 'x'.repeat(900)}).name.length, 255);
        assert.equal(hostActivityEmbedded(42, {...file, name: undefined}).name, '');
    });

    it('moves its buffer to the app instead of copying it', () => {
        const message = hostActivityEmbedded(42, file);
        assert.deepEqual(embedTransfer(message), [file.data]);
        assert.deepEqual(embedTransfer(null), []);
    });
});

describe('rumbos:host-activity-embed-failed', () => {
    it('names the reason, and any other reason reads as unavailable', () => {
        for (const reason of ['not_found', 'forbidden', 'unsupported', 'too_large', 'unavailable']) {
            assert.deepEqual(hostActivityEmbedFailed(42, reason),
                {type: MESSAGE.HOST_ACTIVITY_EMBED_FAILED, v: 1, cmid: 42, reason});
        }
        assert.equal(hostActivityEmbedFailed(42, 'teapot').reason, 'unavailable');
        assert.equal(hostActivityEmbedFailed(42, undefined).reason, 'unavailable');
    });
});

describe('the embed page answers', () => {
    it('map to the reasons the app understands, and anything else is unavailable', () => {
        assert.equal(embedReasonForStatus(403), 'forbidden');
        assert.equal(embedReasonForStatus(404), 'not_found');
        assert.equal(embedReasonForStatus(413), 'too_large');
        assert.equal(embedReasonForStatus(415), 'unsupported');
        for (const status of [0, 400, 401, 500, 502, 503]) {
            assert.equal(embedReasonForStatus(status), 'unavailable', String(status));
        }
    });

    it('only types on the list are embedded', () => {
        assert.equal(isEmbedType('application/pdf'), true);
        assert.equal(isEmbedType('audio/mpeg'), true);
        assert.equal(isEmbedType('text/html'), false);
        assert.equal(isEmbedType('image/svg+xml'), false);
    });
});

describe('capabilities.embed', () => {
    it('is announced when the host can give the file, and absent otherwise', () => {
        assert.equal(hostCapabilities({tutor: false, canEdit: false, embed: true}).embed, true);
        assert.equal('embed' in hostCapabilities({tutor: false, canEdit: false}), false);
        assert.equal(Object.values(hostCapabilities({tutor: true, canEdit: true, embed: true})).includes(false), false);
    });
});
