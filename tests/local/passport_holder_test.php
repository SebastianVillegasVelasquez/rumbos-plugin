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

/**
 * Tests of the passport holder's data.
 *
 * @package    format_rumbos
 * @category   test
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\passport_holder::class)]
final class passport_holder_test extends \advanced_testcase {
    public function test_name_and_completion_date(): void {
        global $DB;
        $this->resetAfterTest();
        $course = $this->getDataGenerator()->create_course();
        $context = \context_course::instance($course->id);
        $user = $this->getDataGenerator()->create_user(['firstname' => 'Ana', 'lastname' => 'Ruiz']);
        $this->setUser($user);

        $holder = passport_holder::for_course((int) $course->id, $context);
        $this->assertSame(['userName' => 'Ana Ruiz', 'courseCompletedAt' => null], $holder);

        $DB->insert_record('course_completions', (object) [
            'userid' => $user->id,
            'course' => $course->id,
            'timecompleted' => 1796122800,
        ]);
        $holder = passport_holder::for_course((int) $course->id, $context);
        $this->assertSame(gmdate('Y-m-d\TH:i:s\Z', 1796122800), $holder['courseCompletedAt']);
    }

    public function test_a_guest_has_no_passport_data(): void {
        $this->resetAfterTest();
        $course = $this->getDataGenerator()->create_course();
        $this->setGuestUser();

        $holder = passport_holder::for_course((int) $course->id, \context_course::instance($course->id));
        $this->assertSame(['userName' => '', 'courseCompletedAt' => null], $holder);
    }
}
