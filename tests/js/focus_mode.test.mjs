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
 * Unit tests for the decisions of the focus mode (contract v5.13). Run with `pnpm test`.
 *
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {EFFECT, EXIT_REASONS, PHASE, createFocusMachine} from '../../amd/src/focus_mode.js';

const {SAVE_VIEW, HIDE_MAP, SUSPEND, PUSH_HISTORY, POP_HISTORY, SHOW_MAP, RESTORE_VIEW, RESUME} = EFFECT;
const OPENED = [SAVE_VIEW, HIDE_MAP, SUSPEND, PUSH_HISTORY];
const RESTORED = [SHOW_MAP, RESTORE_VIEW, RESUME];

/**
 * A machine with an activity open.
 *
 * @returns {Object}
 */
const opened = () => {
    const machine = createFocusMachine();
    machine.open(41);
    return machine;
};

describe('opening', () => {
    it('takes the map out, suspends the app and adds one history entry', () => {
        const machine = createFocusMachine();
        assert.equal(machine.mapAllowed, true);
        const result = machine.open(41);
        assert.deepEqual(result, {ok: true, effects: OPENED});
        assert.equal(machine.phase, PHASE.ACTIVITY);
        assert.equal(machine.mapAllowed, false);
        assert.equal(machine.cmid, 41);
        assert.equal(machine.suspended, true);
        assert.equal(machine.historyPushed, true);
    });

    it('refuses a second open while one is open, and changes nothing', () => {
        const machine = opened();
        assert.deepEqual(machine.open(42), {ok: false, effects: []});
        assert.equal(machine.cmid, 41);
        assert.equal(machine.phase, PHASE.ACTIVITY);
    });

    for (const bad of [0, -3, 1.5, '7', null, undefined, NaN]) {
        it(`refuses ${String(bad)} as an activity`, () => {
            const machine = createFocusMachine();
            assert.deepEqual(machine.open(bad), {ok: false, effects: []});
            assert.equal(machine.mapAllowed, true);
        });
    }
});

describe('every way out of an activity', () => {
    // [reason, effects of the exit, phase after it].
    const table = [
        ['close', [POP_HISTORY], PHASE.CLOSING],
        ['finish', [POP_HISTORY], PHASE.CLOSING],
        ['loadfail', [POP_HISTORY], PHASE.CLOSING],
        ['visibility', [POP_HISTORY], PHASE.CLOSING],
        ['watchdog', [POP_HISTORY], PHASE.CLOSING],
        ['back', [], PHASE.CLOSING],
        ['pagehide', RESTORED, PHASE.MAP],
    ];

    for (const [reason, effects, phase] of table) {
        it(`${reason}: ${effects.length ? effects.join(', ') : 'no effect'}, then ${phase}`, () => {
            const machine = opened();
            assert.deepEqual(machine.exit(reason), {ok: true, cmid: 41, effects});
            assert.equal(machine.phase, phase);
            assert.equal(machine.historyPushed, false);
            // The same open cannot be left twice, by this way or by another.
            for (const again of EXIT_REASONS) {
                assert.deepEqual(machine.exit(again).effects.filter((effect) => effect === POP_HISTORY), [], again);
                assert.equal(machine.exit(again).ok, false, again);
            }
        });
    }

    it('covers every reason the host can give', () => {
        assert.deepEqual(table.map(([reason]) => reason).sort(), [...EXIT_REASONS].sort());
    });

    it('does not take a history entry off that the browser already took off', () => {
        const machine = opened();
        machine.historyConsumed();
        assert.deepEqual(machine.exit('close').effects, []);
    });

    it('refuses a reason it does not know and stays open', () => {
        const machine = opened();
        assert.equal(machine.exit('because').ok, false);
        assert.equal(machine.exit(undefined).ok, false);
        assert.equal(machine.phase, PHASE.ACTIVITY);
    });

    it('does nothing when no activity is open', () => {
        const machine = createFocusMachine();
        for (const reason of EXIT_REASONS) {
            assert.deepEqual(machine.exit(reason), {ok: false, cmid: null, effects: []}, reason);
        }
        assert.equal(machine.mapAllowed, true);
    });
});

describe('settling', () => {
    it('brings the map back and resumes the app, once', () => {
        const machine = opened();
        machine.exit('close');
        assert.equal(machine.mapAllowed, false, 'the map stays out while the host finishes closing');
        assert.deepEqual(machine.settle(), {ok: true, effects: RESTORED});
        assert.equal(machine.mapAllowed, true);
        assert.equal(machine.suspended, false);
        assert.deepEqual(machine.settle(), {ok: false, effects: []});
    });

    it('does nothing while an activity is open: the map is never restored over it', () => {
        const machine = opened();
        assert.deepEqual(machine.settle(), {ok: false, effects: []});
        assert.equal(machine.mapAllowed, false);
    });

    it('does nothing when nothing is open', () => {
        assert.deepEqual(createFocusMachine().settle(), {ok: false, effects: []});
    });
});

describe('opening while the last close is still finishing', () => {
    it('takes the new activity without suspending the app again or saving the view again', () => {
        const machine = opened();
        machine.exit('close');
        assert.deepEqual(machine.open(42), {ok: true, effects: [HIDE_MAP, PUSH_HISTORY]});
        assert.equal(machine.cmid, 42);
        assert.equal(machine.suspended, true);
        assert.equal(machine.mapAllowed, false);
    });

    it('the pending settle of the old close does not bring the map back over the new activity', () => {
        const machine = opened();
        machine.exit('close');
        machine.open(42);
        assert.deepEqual(machine.settle(), {ok: false, effects: []});
        assert.equal(machine.mapAllowed, false);
        // The new activity closes normally and the app resumes once, at the end.
        assert.equal(machine.exit('close').ok, true);
        assert.deepEqual(machine.settle(), {ok: true, effects: RESTORED});
    });

    it('lets the app be suspended and resumed exactly once across two activities in a row', () => {
        const machine = createFocusMachine();
        const effects = [];
        const note = (result) => effects.push(...result.effects);
        note(machine.open(1));
        note(machine.exit('close'));
        note(machine.open(2));
        note(machine.settle());
        note(machine.exit('finish'));
        note(machine.settle());
        assert.equal(effects.filter((effect) => effect === SUSPEND).length, 1);
        assert.equal(effects.filter((effect) => effect === RESUME).length, 1);
        assert.equal(effects.filter((effect) => effect === PUSH_HISTORY).length, 2);
        assert.equal(effects.filter((effect) => effect === POP_HISTORY).length, 2);
    });
});

describe('the single guard', () => {
    it('allows the map only in the map phase, on every path', () => {
        const machine = createFocusMachine();
        const seen = [];
        const note = () => seen.push(machine.mapAllowed);
        note();
        machine.open(1);
        note();
        machine.exit('back');
        note();
        machine.open(2);
        note();
        machine.exit('pagehide');
        note();
        machine.open(3);
        machine.exit('loadfail');
        machine.settle();
        note();
        assert.deepEqual(seen, [true, false, false, false, true, true]);
    });
});
