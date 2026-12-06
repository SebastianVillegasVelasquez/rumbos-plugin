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
 * Pinch zoom must stay allowed (accessibility): nothing the plugin ships may set a maximum scale or turn zoom off.
 * Run with `pnpm test`.
 *
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, join} from 'node:path';
import {describe, it} from 'node:test';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHIPPED = ['amd/src', 'classes', 'templates', 'lang', 'db'];
const EXTENSIONS = ['.js', '.php', '.mustache', '.css'];
const FORBIDDEN = /maximum-scale|user-scalable|minimum-scale|touch-action\s*:\s*(none|manipulation|pan-)/i;

/**
 * @param {string} directory
 * @returns {string[]}
 */
const files = (directory) => readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? files(path) : [path];
});

describe('zoom is never locked', () => {
    const paths = [...SHIPPED.flatMap((directory) => files(join(root, directory))), join(root, 'styles.css'), join(root, 'lib.php'),
        join(root, 'format.php')].filter((path) => EXTENSIONS.includes(extname(path)));

    it('looks at the shipped files', () => {
        assert.ok(paths.length > 20);
    });

    it('sets no maximum scale, no user-scalable and no touch-action that stops the pinch', () => {
        const found = paths.filter((path) => FORBIDDEN.test(readFileSync(path, 'utf8'))).map((path) => path.slice(root.length + 1));
        assert.deepEqual(found, []);
    });
});
