<?php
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

namespace format_rumbos\local;

use format_rumbos\level_fixture;

defined('MOODLE_INTERNAL') || die();

require_once(__DIR__ . '/../fixtures/level_fixture.php');

/**
 * Tests that a closed level closes its activities, whichever way they are reached.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\level_gate::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos::class)]
final class level_activities_test extends \advanced_testcase {
    use level_fixture;

    /**
     * Whether a user who opens the address of an activity is turned away, as require_login() leaves it.
     *
     * @param \stdClass $module
     * @param \stdClass $user
     * @return bool
     */
    private function is_turned_away(\stdClass $module, \stdClass $user): bool {
        $this->setUser($user);
        $cm = get_fast_modinfo($module->course)->get_cm($module->cmid);
        try {
            (new \moodle_page())->set_cm($cm);
        } catch (\moodle_exception $e) {
            // The command line cannot be redirected, so redirect() says so instead.
            $this->assertSame('redirecterrordetected', $e->errorcode);
            return true;
        }
        return false;
    }

    /**
     * Only a student who has not completed the previous level is turned away.
     */
    public function test_only_a_blocked_student_is_turned_away(): void {
        $this->start_levels();
        $a1 = $this->level('1000');
        $a2 = $this->level('1001');
        $first = $this->getDataGenerator()->create_module('page', ['course' => $a1->id]);
        $second = $this->getDataGenerator()->create_module('page', ['course' => $a2->id]);
        $this->gate_on(['1000', '1001']);
        $user = $this->student($a1, $a2);
        $teacher = $this->getDataGenerator()->create_user();
        $this->getDataGenerator()->enrol_user($teacher->id, $a2->id, 'editingteacher');

        $this->assertFalse($this->is_turned_away($first, $user));
        $this->assertTrue($this->is_turned_away($second, $user));
        $this->assertFalse($this->is_turned_away($second, $teacher));

        $this->complete($a1, $user);
        $this->assertFalse($this->is_turned_away($second, $user));
    }

    /**
     * With the gate off, or Rumbos off, nothing changes.
     */
    public function test_the_switches_leave_activities_open(): void {
        $this->start_levels();
        $a1 = $this->level('1000');
        $a2 = $this->level('1001');
        $second = $this->getDataGenerator()->create_module('page', ['course' => $a2->id]);
        $this->gate_on(['1000', '1001']);
        $user = $this->student($a1, $a2);
        $this->assertTrue($this->is_turned_away($second, $user));

        set_config('enabled', 0, 'format_rumbos');
        $this->assertFalse($this->is_turned_away($second, $user));

        set_config('enabled', 1, 'format_rumbos');
        set_config('levelgate', 0, 'format_rumbos');
        $this->assertFalse($this->is_turned_away($second, $user));
    }
}
