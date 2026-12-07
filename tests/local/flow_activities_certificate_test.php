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

use core_external\external_api;
use format_rumbos\external\list_flow_activities;
use format_rumbos\external\resolve_flow_activity;

/**
 * Tests for the custom certificate (mod_customcert) as a flow step: who may list it, who may open it, and that
 * opening it grants nothing.
 *
 * mod_customcert is a third party module: these tests are skipped on a site that does not have it.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\flow_activities::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\external\list_flow_activities::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\external\resolve_flow_activity::class)]
final class flow_activities_certificate_test extends \advanced_testcase {
    /**
     * Creates a course with a student, an editing teacher and a certificate with view completion.
     *
     * @param array $options Fields of the certificate to set.
     * @return array [course, cmid, student, teacher]
     */
    private function setup_course(array $options = []): array {
        if (\core_component::get_component_directory('mod_customcert') === null) {
            $this->markTestSkipped('mod_customcert is not installed on this site.');
        }
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['format' => 'rumbos', 'enablecompletion' => 1]);
        $student = $gen->create_user();
        $teacher = $gen->create_user();
        $gen->enrol_user($student->id, $course->id, 'student');
        $gen->enrol_user($teacher->id, $course->id, 'editingteacher');

        $this->setAdminUser();
        $cmid = (int) $gen->create_module('customcert', $options + [
            'course' => $course->id, 'name' => 'Certificado',
            'completion' => COMPLETION_TRACKING_AUTOMATIC, 'completionview' => 1,
        ])->cmid;
        return [$course, $cmid, $student, $teacher];
    }

    /**
     * What the student is answered, as the web service returns it.
     *
     * @param \stdClass $course
     * @param int $cmid
     * @return array
     */
    private function open(\stdClass $course, int $cmid): array {
        return external_api::clean_returnvalue(
            resolve_flow_activity::execute_returns(),
            resolve_flow_activity::execute((int) $course->id, $cmid)
        );
    }

    /**
     * The editor is offered the certificate, with its visibility and no address.
     */
    public function test_the_editor_is_offered_the_certificate(): void {
        [$course, $cmid, , $teacher] = $this->setup_course();

        $this->setUser($teacher);
        $items = external_api::clean_returnvalue(
            list_flow_activities::execute_returns(),
            list_flow_activities::execute((int) $course->id)
        )['items'];

        $this->assertSame([['cmid' => $cmid, 'name' => 'Certificado', 'modname' => 'customcert', 'visible' => true]], $items);
    }

    /**
     * A student opens it on the module's own view page.
     */
    public function test_a_student_opens_the_view_page(): void {
        global $CFG;
        [$course, $cmid, $student] = $this->setup_course();

        $this->setUser($student);
        $this->assertSame([
            'url' => "{$CFG->wwwroot}/mod/customcert/view.php?id={$cmid}",
            'title' => 'Certificado',
            'modname' => 'customcert',
            'error' => '',
        ], $this->open($course, $cmid));
    }

    /**
     * Asking to open it issues nothing and completes nothing: both are the module's, when the student gets the PDF.
     */
    public function test_opening_issues_and_completes_nothing(): void {
        global $DB;
        [$course, $cmid, $student] = $this->setup_course();

        $this->setUser($student);
        $this->open($course, $cmid);

        $this->assertSame(0, $DB->count_records('customcert_issues'));
        $this->assertSame(0, $DB->count_records('course_modules_completion', ['coursemoduleid' => $cmid]));
    }

    /**
     * Hidden and restricted certificates are "forbidden", with no address and no error raised or logged.
     *
     * @param string $field The course module field that closes the certificate.
     * @param string|int $value
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('closed_to_students')]
    public function test_a_certificate_closed_to_the_student_is_forbidden(string $field, $value): void {
        global $DB;
        [$course, $cmid, $student] = $this->setup_course();
        $DB->set_field('course_modules', $field, $value, ['id' => $cmid]);
        rebuild_course_cache((int) $course->id, true);

        $this->setUser($student);
        $sink = $this->redirectEvents();
        $this->assertSame(['url' => '', 'title' => '', 'modname' => '', 'error' => 'forbidden'], $this->open($course, $cmid));
        $this->assertSame([], $sink->get_events());
        $this->assertDebuggingNotCalled();
    }

    /**
     * The ways a certificate is closed to a student.
     *
     * @return array
     */
    public static function closed_to_students(): array {
        $until = fn(array $condition): string => json_encode(['op' => '&', 'showc' => [false], 'c' => [$condition]]);
        return [
            'hidden' => ['visible', 0],
            'restricted until a date' => ['availability', $until(['type' => 'date', 'd' => '>=', 't' => 4102444800])],
            'restricted by a profile field' => [
                'availability', $until(['type' => 'profile', 'sf' => 'city', 'op' => 'isequalto', 'v' => 'Nowhere']),
            ],
        ];
    }

    /**
     * Without the module's view capability the answer is "forbidden".
     */
    public function test_without_the_view_capability_it_is_forbidden(): void {
        global $DB;
        [$course, $cmid, $student] = $this->setup_course();
        $role = (int) $DB->get_field('role', 'id', ['shortname' => 'student'], MUST_EXIST);
        assign_capability('mod/customcert:view', CAP_PROHIBIT, $role, \core\context\module::instance($cmid), true);

        $this->setUser($student);
        $this->assertSame('forbidden', $this->open($course, $cmid)['error']);
    }

    /**
     * A certificate of another course is "not found", even for someone enrolled there.
     */
    public function test_a_certificate_of_another_course_is_not_found(): void {
        [$course, , $student] = $this->setup_course();
        $this->setAdminUser();
        $other = $this->getDataGenerator()->create_course(['format' => 'rumbos']);
        $foreign = (int) $this->getDataGenerator()->create_module('customcert', ['course' => $other->id])->cmid;
        $this->getDataGenerator()->enrol_user($student->id, $other->id, 'student');

        $this->setUser($student);
        $this->assertSame('not_found', $this->open($course, $foreign)['error']);
    }

    /**
     * A passing result that auto-completes the content leaves the certificate alone.
     */
    public function test_a_pass_never_completes_the_certificate(): void {
        [$course, , $student] = $this->setup_course();

        $record = get_course($course->id);
        $required = content_autocomplete::required($record, (int) $student->id, new \completion_info($record));

        $this->assertSame([], $required);
    }
}
