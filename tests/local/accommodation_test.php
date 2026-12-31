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

use core\context\course as context_course;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

/**
 * Tests for the exam accommodations: who can grant them, what the launch says and the teacher's page.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\accommodation::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\event\accommodation_updated::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\form\accommodation_form::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\launch_assertion::class)]
final class accommodation_test extends \advanced_testcase {
    /** @var \stdClass The course. */
    private \stdClass $course;

    /** @var \stdClass A student of the course. */
    private \stdClass $student;

    /** @var \stdClass An editing teacher of the course. */
    private \stdClass $teacher;

    /**
     * A course with a student and a teacher, and keys that PHPUnit can decrypt.
     */
    protected function setUp(): void {
        parent::setUp();
        $this->resetAfterTest();
        foreach (['privatekey', 'publickey', 'kid', 'hmacsecret'] as $name) {
            unset_config($name, 'format_rumbos');
        }
        $generator = $this->getDataGenerator();
        $this->course = $generator->create_course(['format' => 'rumbos']);
        $this->student = $generator->create_and_enrol($this->course, 'student', ['firstname' => 'Ana', 'lastname' => 'Ruiz']);
        $this->teacher = $generator->create_and_enrol($this->course, 'editingteacher');
        $this->setUser($this->teacher);
    }

    /**
     * The accommodation claims of a user's launch assertion.
     *
     * @param \stdClass $user
     * @return array
     */
    private function claims(\stdClass $user): array {
        $token = launch_assertion::create($this->course->id, $user->id)['token'];
        $claims = (array) JWT::decode($token, new Key(key_manager::get_public_key(), 'RS256'));
        return array_intersect_key($claims, ['exam_extra_time' => 1, 'exam_no_listening' => 1]);
    }

    /**
     * What the page prints.
     *
     * @param array $query
     * @return string
     */
    private function page(array $query = []): string {
        global $CFG, $PAGE, $OUTPUT, $DB, $USER, $SESSION, $SITE;

        $PAGE = new \moodle_page();
        $_GET = ['id' => $this->course->id] + $query;
        ob_start();
        try {
            include($CFG->dirroot . '/course/format/rumbos/accommodations.php');
        } finally {
            $html = ob_get_clean();
            $_GET = [];
        }
        return $html;
    }

    /**
     * Nothing is granted by default, and the assertion is the one it was.
     */
    public function test_nothing_by_default(): void {
        $this->assertSame(['extratime' => 0, 'nolistening' => false], accommodation::get($this->course->id, $this->student->id));
        $this->assertSame([], $this->claims($this->student));
    }

    /**
     * What is granted travels signed, only for that student, and stops when it is withdrawn.
     */
    public function test_more_time_travels_in_the_assertion(): void {
        $other = $this->getDataGenerator()->create_and_enrol($this->course, 'student');
        accommodation::set($this->course->id, $this->student->id, 50, false);
        $this->assertSame(['exam_extra_time' => 50], $this->claims($this->student));
        $this->assertSame([], $this->claims($other));

        accommodation::set($this->course->id, $this->student->id, 0, false);
        $this->assertSame([], $this->claims($this->student));
        $this->assertSame(0, $GLOBALS['DB']->count_records(accommodation::TABLE));
    }

    /**
     * The exam without listening needs the site's switch, also for who already had it.
     */
    public function test_no_listening_needs_the_site_to_allow_it(): void {
        accommodation::set($this->course->id, $this->student->id, 0, true);
        $this->assertSame([], $this->claims($this->student));
        set_config('allownolistening', 1, 'format_rumbos');
        $this->assertSame(['exam_no_listening' => true], $this->claims($this->student));
    }

    /**
     * An editor only previews the exam: no claim.
     */
    public function test_an_editor_has_none(): void {
        accommodation::set($this->course->id, $this->teacher->id, 100, false);
        $this->assertSame([], $this->claims($this->teacher));
        $this->assertFalse(accommodation::can_grant_to($this->course, $this->teacher->id));
    }

    /**
     * Only the percents offered are accepted.
     */
    public function test_an_unknown_percent_is_refused(): void {
        $this->expectException(\coding_exception::class);
        accommodation::set($this->course->id, $this->student->id, 30, false);
    }

    /**
     * Each change leaves who did it in the logs; saving the same does not.
     */
    public function test_a_change_is_logged_once(): void {
        $sink = $this->redirectEvents();
        accommodation::set($this->course->id, $this->student->id, 25, false);
        accommodation::set($this->course->id, $this->student->id, 25, false);
        $events = $sink->get_events();
        $this->assertCount(1, $events);
        $this->assertInstanceOf(\format_rumbos\event\accommodation_updated::class, $events[0]);
        $this->assertEquals($this->teacher->id, $events[0]->userid);
        $this->assertEquals($this->student->id, $events[0]->relateduserid);
        $this->assertStringContainsString('25% more time, with the listening section', $events[0]->get_description());
    }

    /**
     * The list has the students, not the staff, and finds them by name.
     */
    public function test_the_list_of_students(): void {
        $this->getDataGenerator()->create_and_enrol($this->course, 'student', ['firstname' => 'Luis', 'lastname' => 'Abad']);
        accommodation::set($this->course->id, $this->student->id, 100, false);
        [$students, $total] = accommodation::students($this->course, '', 0, 50);
        $this->assertSame(2, $total);
        $this->assertSame(['Abad', 'Ruiz'], array_values(array_map(fn($one) => $one->lastname, $students)));
        $this->assertEquals(100, $students[$this->student->id]->extratime);

        [$students, $total] = accommodation::students($this->course, 'ana r', 0, 50);
        $this->assertSame([1, [(int) $this->student->id]], [$total, array_map('intval', array_keys($students))]);
        [$students, $total] = accommodation::students($this->course, '', 1, 1);
        $this->assertSame([2, 1], [$total, count($students)]);
    }

    /**
     * With separate groups a teacher who does not see them all only reaches their own.
     */
    public function test_separate_groups_are_respected(): void {
        global $DB;
        $DB->set_field('course', 'groupmode', SEPARATEGROUPS, ['id' => $this->course->id]);
        $course = get_course($this->course->id);
        $context = context_course::instance($course->id);
        $role = $DB->get_field('role', 'id', ['shortname' => 'editingteacher']);
        assign_capability('moodle/site:accessallgroups', CAP_PREVENT, $role, $context->id, true);
        $this->assertSame([[], 0], accommodation::students($course, '', 0, 50));
        $this->assertFalse(accommodation::can_grant_to($course, $this->student->id));

        $group = $this->getDataGenerator()->create_group(['courseid' => $course->id]);
        groups_add_member($group, $this->teacher);
        groups_add_member($group, $this->student);
        $this->assertTrue(accommodation::can_grant_to($course, $this->student->id));
        $this->assertSame(1, accommodation::students($course, '', 0, 50)[1]);
    }

    /**
     * The page lists the students and offers what the site allows.
     */
    public function test_the_page(): void {
        accommodation::set($this->course->id, $this->student->id, 50, false);
        $html = $this->page();
        $this->assertStringContainsString('Ana Ruiz', $html);
        $this->assertStringContainsString('50% more', $html);
        $this->assertStringNotContainsString('Exam without listening', $html);

        $html = $this->page(['userid' => $this->student->id]);
        $this->assertStringContainsString('Exam accommodations: Ana Ruiz', $html);
        $this->assertStringNotContainsString('name="nolistening"', $html);
        set_config('allownolistening', 1, 'format_rumbos');
        $this->assertStringContainsString('name="nolistening"', $this->page(['userid' => $this->student->id]));
    }

    /**
     * A student cannot open the page.
     */
    public function test_the_page_is_not_for_students(): void {
        $this->setUser($this->student);
        $this->expectException(\required_capability_exception::class);
        $this->page();
    }

    /**
     * Someone who is not a student of the course cannot be given anything.
     */
    public function test_the_page_refuses_who_is_not_a_student(): void {
        $stranger = $this->getDataGenerator()->create_user();
        $this->expectException(\moodle_exception::class);
        $this->page(['userid' => $stranger->id]);
    }

    /**
     * Deleting the user or the course forgets it.
     */
    public function test_it_goes_with_the_user_and_the_course(): void {
        global $DB;
        $other = $this->getDataGenerator()->create_and_enrol($this->course, 'student');
        accommodation::set($this->course->id, $this->student->id, 50, false);
        accommodation::set($this->course->id, $other->id, 50, false);
        $this->setAdminUser();
        delete_user($this->student);
        $this->assertSame([(int) $other->id], array_map('intval', $DB->get_fieldset(accommodation::TABLE, 'userid')));
        delete_course($this->course, false);
        $this->assertSame(0, $DB->count_records(accommodation::TABLE));
    }
}
