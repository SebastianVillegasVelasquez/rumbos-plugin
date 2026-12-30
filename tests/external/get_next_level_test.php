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

namespace format_rumbos\external;

use core_external\external_api;
use format_rumbos\level_fixture;

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once(__DIR__ . '/../fixtures/level_fixture.php');

/**
 * Tests for the function that says which course follows a level.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\external\get_next_level::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\next_level::class)]
final class get_next_level_test extends \advanced_testcase {
    use level_fixture;

    /** @var array What the function answers when there is nowhere to go. */
    private const NOWHERE = ['available' => false, 'id' => 0, 'name' => '', 'url' => ''];

    /**
     * Two levels of a chain and a student of the first one, logged in.
     *
     * @param bool $both Whether the student is enrolled in the second level too.
     * @return array [first course, second course, student]
     */
    private function levels(bool $both = true): array {
        $this->resetAfterTest();
        $generator = $this->getDataGenerator();
        $first = $generator->create_course(['format' => 'rumbos', 'idnumber' => '1000']);
        $second = $generator->create_course(['format' => 'rumbos', 'idnumber' => '1001', 'fullname' => 'Nivel <b>A2</b> & más']);
        set_config('levelchain', '1000,1001', 'format_rumbos');
        $student = $generator->create_and_enrol($first, 'student');
        if ($both) {
            $generator->enrol_user($student->id, $second->id, 'student');
        }
        $this->setUser($student);
        return [$first, $second, $student];
    }

    /**
     * Runs the function the way the AJAX layer does.
     *
     * @param int $courseid
     * @param int $nextcourseid
     * @return array
     */
    private function call(int $courseid, int $nextcourseid = 0): array {
        return external_api::clean_returnvalue(
            get_next_level::execute_returns(),
            get_next_level::execute($courseid, $nextcourseid)
        );
    }

    /**
     * Without a course of the author's, the chain says which one is next; its name is plain text.
     */
    public function test_the_chain_says_the_next_course(): void {
        [$first, $second] = $this->levels();

        $reply = $this->call($first->id);

        $this->assertTrue($reply['available']);
        $this->assertSame((int) $second->id, $reply['id']);
        $this->assertSame('Nivel A2 & más', $reply['name']);
        $this->assertSame((new \core\url('/course/view.php', ['id' => $second->id]))->out(false), $reply['url']);
    }

    /**
     * The course the author named wins over the chain.
     */
    public function test_the_course_of_the_map_wins(): void {
        [$first, , $student] = $this->levels();
        $other = $this->getDataGenerator()->create_course(['fullname' => 'Otro']);
        $this->getDataGenerator()->enrol_user($student->id, $other->id, 'student');

        $this->assertSame('Otro', $this->call($first->id, (int) $other->id)['name']);
    }

    /**
     * The last level, the course itself, the site and a course that does not exist lead nowhere.
     */
    public function test_nowhere_to_go(): void {
        [$first, $second] = $this->levels();

        $this->assertSame(self::NOWHERE, $this->call($second->id));
        $this->assertSame(self::NOWHERE, $this->call($first->id, (int) $first->id));
        $this->assertSame(self::NOWHERE, $this->call($first->id, (int) SITEID));
        $this->assertSame(self::NOWHERE, $this->call($first->id, 999999));
    }

    /**
     * A course the student is not enrolled in is not offered, nor named, even when guests may look around.
     */
    public function test_a_course_the_student_cannot_enter(): void {
        global $DB;

        [$first, $second] = $this->levels(false);
        $this->assertSame(self::NOWHERE, $this->call($first->id));

        $DB->set_field('enrol', 'status', ENROL_INSTANCE_ENABLED, ['courseid' => $second->id, 'enrol' => 'guest']);
        $this->assertSame(self::NOWHERE, $this->call($first->id));
    }

    /**
     * Opens the self enrolment of a course.
     *
     * @param int $courseid
     * @param string $key
     */
    private function open_enrolment(int $courseid, string $key = ''): void {
        global $DB;

        $DB->set_field('enrol', 'status', ENROL_INSTANCE_ENABLED, ['courseid' => $courseid, 'enrol' => 'self']);
        $DB->set_field('enrol', 'customint6', 1, ['courseid' => $courseid, 'enrol' => 'self']);
        $DB->set_field('enrol', 'password', $key, ['courseid' => $courseid, 'enrol' => 'self']);
    }

    /**
     * A course the student can enrol in by themselves is offered; the course page takes them to do it.
     */
    public function test_a_course_open_to_self_enrolment(): void {
        [$first, $second] = $this->levels(false);
        $this->open_enrolment($second->id);

        $reply = $this->call($first->id);

        $this->assertTrue($reply['available']);
        $this->assertSame((int) $second->id, $reply['id']);
    }

    /**
     * With a key, or hidden, it is neither offered nor named.
     */
    public function test_a_course_not_everyone_can_enrol_in(): void {
        [$first, $second] = $this->levels(false);
        $this->open_enrolment($second->id, 'secret');
        $this->assertSame(self::NOWHERE, $this->call($first->id));

        $this->open_enrolment($second->id);
        course_change_visibility($second->id, false);
        $this->assertSame(self::NOWHERE, $this->call($first->id));
    }

    /**
     * The level gate also decides for a course the student would enrol in.
     */
    public function test_the_level_gate_decides_before_enrolling(): void {
        $this->start_levels();
        $a1 = $this->level('1000');
        $a2 = $this->level('1001');
        $this->gate_on(['1000', '1001']);
        $student = $this->student($a1);
        $this->setUser($student);
        $this->open_enrolment($a2->id);

        $this->assertSame(self::NOWHERE, $this->call($a1->id));

        $this->complete($a1, $student);
        $this->assertSame('Level 1001', $this->call($a1->id)['name']);
    }

    /**
     * A hidden course is not offered to its students.
     */
    public function test_a_hidden_course(): void {
        [$first, $second] = $this->levels();
        course_change_visibility($second->id, false);

        $this->assertSame(self::NOWHERE, $this->call($first->id));
    }

    /**
     * With the level gate on, the next level is offered once this one is complete in Moodle.
     */
    public function test_the_level_gate_decides(): void {
        $this->start_levels();
        $a1 = $this->level('1000');
        $a2 = $this->level('1001');
        $this->gate_on(['1000', '1001']);
        $student = $this->student($a1, $a2);
        $this->setUser($student);

        $this->assertSame(self::NOWHERE, $this->call($a1->id));

        $this->complete($a1, $student);
        $this->assertSame('Level 1001', $this->call($a1->id)['name']);
    }
}
