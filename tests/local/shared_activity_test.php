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

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once($CFG->libdir . '/completionlib.php');

/**
 * Tests for the activities that are done once per student, whatever the course.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\shared_activity::class)]
final class shared_activity_test extends \advanced_testcase {
    /** @var \stdClass The course being looked at. */
    private \stdClass $here;

    /** @var \stdClass Any other course of the site. */
    private \stdClass $there;

    /** @var \stdClass A student of both. */
    private \stdClass $student;

    protected function setUp(): void {
        parent::setUp();
        $this->resetAfterTest();
        $this->setAdminUser();
        $gen = $this->getDataGenerator();
        $this->here = $gen->create_course(['format' => 'rumbos', 'enablecompletion' => 1]);
        $this->there = $gen->create_course(['enablecompletion' => 1]);
        $this->student = $gen->create_user();
        $gen->enrol_user($this->student->id, $this->here->id, 'student');
        $gen->enrol_user($this->student->id, $this->there->id, 'student');
    }

    /**
     * A tracked activity.
     *
     * @param \stdClass $course
     * @param string $idnumber
     * @param string $modname
     * @return int Course module id.
     */
    private function activity(\stdClass $course, string $idnumber = 'U0M1S', string $modname = 'scorm'): int {
        return (int) $this->getDataGenerator()->create_module($modname, [
            'course' => $course->id, 'idnumber' => $idnumber, 'completion' => COMPLETION_TRACKING_MANUAL,
        ])->cmid;
    }

    /**
     * Records a completion state for a user.
     *
     * @param int $cmid
     * @param int $state
     * @param int|null $userid The student by default.
     */
    private function complete(int $cmid, int $state = COMPLETION_COMPLETE, ?int $userid = null): void {
        global $DB;
        $DB->insert_record('course_modules_completion', (object) [
            'coursemoduleid' => $cmid, 'userid' => $userid ?? $this->student->id,
            'completionstate' => $state, 'timemodified' => time(),
        ]);
    }

    /**
     * The activities of this course the student did in another one.
     *
     * @return int[]
     */
    private function elsewhere(): array {
        $modinfo = get_fast_modinfo($this->here->id, $this->student->id);
        return array_keys(shared_activity::completed_elsewhere($modinfo, (int) $this->student->id));
    }

    public function test_done_in_another_course(): void {
        $cmid = $this->activity($this->here);
        $other = $this->activity($this->there);
        $this->assertSame([], $this->elsewhere());

        $this->complete($other);
        $this->assertSame([$cmid], $this->elsewhere());
    }

    public function test_passed_counts_and_failed_or_incomplete_do_not(): void {
        global $DB;
        $cmid = $this->activity($this->here);
        $other = $this->activity($this->there);
        $expected = [
            COMPLETION_INCOMPLETE => [], COMPLETION_COMPLETE_FAIL => [], COMPLETION_COMPLETE_PASS => [$cmid],
        ];
        foreach ($expected as $state => $found) {
            $DB->delete_records('course_modules_completion');
            $this->complete($other, $state);
            $this->assertSame($found, $this->elsewhere(), "State $state");
        }
    }

    public function test_what_does_not_count(): void {
        // Done in this course, by another user, with another code, or in another kind of activity.
        $this->complete($this->activity($this->here));
        $this->complete($this->activity($this->there), COMPLETION_COMPLETE, (int) $this->getDataGenerator()->create_user()->id);
        $this->activity($this->here, 'U1M1S');
        $this->complete($this->activity($this->there, 'U1M1S'));
        $this->complete($this->activity($this->there, 'U0M1S', 'page'));

        $this->assertSame([], $this->elsewhere());
    }

    public function test_the_setting_decides_the_codes(): void {
        $this->activity($this->here);
        $this->complete($this->activity($this->there));
        $second = $this->activity($this->here, 'U9M9S');
        $this->complete($this->activity($this->there, 'U9M9S'));

        set_config('sharedactivities', 'U9M9S', 'format_rumbos');
        $this->assertSame([$second], $this->elsewhere());
        set_config('sharedactivities', '', 'format_rumbos');
        $this->assertSame([], $this->elsewhere());
    }

    public function test_the_course_state_says_it_only_when_true(): void {
        $cmid = $this->activity($this->here);
        $plain = $this->activity($this->here, 'U1M1S');
        $this->complete($this->activity($this->there));
        $this->setUser($this->student);

        $state = course_state::for_user((int) $this->here->id, (int) $this->student->id);
        $activities = array_column($state['activities'], null, 'cmid');
        $this->assertTrue($activities[$cmid]['completedElsewhere']);
        $this->assertSame('incomplete', $activities[$cmid]['completion']);
        $this->assertArrayNotHasKey('completedElsewhere', $activities[$plain]);
    }

    public function test_passing_a_level_does_not_complete_it(): void {
        $this->activity($this->here);
        $plain = $this->activity($this->here, 'U1M1S');
        $course = get_course($this->here->id);

        $required = content_autocomplete::required($course, (int) $this->student->id, new \completion_info($course));
        $this->assertSame([$plain], array_values(array_map(static fn($cm) => (int) $cm->id, $required)));
    }
}
