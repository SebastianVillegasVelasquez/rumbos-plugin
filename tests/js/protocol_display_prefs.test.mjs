import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {MESSAGE, hostDisplayPrefs, parseAppMessage} from '../../amd/src/protocol.js';

const APP = 'https://rumbos.example.com';
const frameWindow = {};
const parse = (data) => parseAppMessage({origin: APP, source: frameWindow, data}, {appOrigin: APP, frameWindow});

describe('display preferences', () => {
    it('accepts only the three menu actions', () => {
        const message = {type: MESSAGE.SET_DISPLAY_PREFS, v: 1, action: 'contrast'};
        assert.deepEqual(parse(message), {type: MESSAGE.SET_DISPLAY_PREFS, action: 'contrast'});
        assert.equal(parse({...message, action: 'reset'}), null);
    });

    it('tells the app what the theme shows', () => {
        assert.deepEqual(hostDisplayPrefs({fontScale: 1.1, contrast: false}),
            {type: 'rumbos:host-display-prefs', v: 1, fontScale: 1.1, contrast: false});
    });

    it('says when the site keeps its own bar in sight', () => {
        assert.equal(hostDisplayPrefs({fontScale: 1, contrast: false}, true).hostBar, true);
    });
});
