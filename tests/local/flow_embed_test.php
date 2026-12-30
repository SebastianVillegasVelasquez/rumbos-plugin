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
require_once($CFG->libdir . '/resourcelib.php');

/**
 * Tests for the file of a resource the app may be given to show inside its own page (host contract v5.15).
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\local\flow_embed::class)]
final class flow_embed_test extends \advanced_testcase {
    /**
     * Makes a course with a student and a file resource holding the given file.
     *
     * @param string $filename Name of the file, whose extension decides its type.
     * @param string $content The bytes.
     * @return array [course, cmid, student]
     */
    private function resource_with(string $filename, string $content = '%PDF-1.4 test'): array {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['format' => 'rumbos']);
        $student = $gen->create_user();
        $gen->enrol_user($student->id, $course->id, 'student');
        $this->setAdminUser();
        $draft = file_get_unused_draft_itemid();
        get_file_storage()->create_file_from_string([
            'contextid' => \context_user::instance(get_admin()->id)->id, 'component' => 'user', 'filearea' => 'draft',
            'itemid' => $draft, 'filepath' => '/', 'filename' => $filename,
        ], $content);
        $cm = $gen->create_module('resource', ['course' => $course->id, 'files' => $draft]);
        return [$course, (int) $cm->cmid, $student];
    }

    /**
     * The types the app may be given are the PDF, the audio and the web images, under one name each.
     */
    public function test_canonical_type(): void {
        $this->assertSame('application/pdf', flow_embed::canonical_type('application/pdf'));
        $this->assertSame('audio/mpeg', flow_embed::canonical_type('audio/mp3'));
        $this->assertSame('audio/mpeg', flow_embed::canonical_type(' Audio/MPEG '));
        $this->assertSame('audio/mp4', flow_embed::canonical_type('audio/x-m4a'));
        $this->assertSame('image/png', flow_embed::canonical_type('image/png'));
        foreach (['text/html', 'image/svg+xml', 'application/zip', 'application/msword', ''] as $type) {
            $this->assertNull(flow_embed::canonical_type($type), $type);
        }
    }

    /**
     * A student gets the file of a PDF resource, with its type.
     */
    public function test_student_gets_a_pdf(): void {
        [$course, $cmid, $student] = $this->resource_with('cartilla.pdf');
        $this->setUser($student);
        $found = flow_embed::find((int) $course->id, $cmid);
        $this->assertArrayNotHasKey('error', $found);
        $this->assertSame('application/pdf', $found['type']);
        $this->assertSame('cartilla.pdf', $found['file']->get_filename());
    }

    /**
     * Audio is passed as audio.
     */
    public function test_student_gets_audio(): void {
        [$course, $cmid, $student] = $this->resource_with('audiolibro.mp3', 'ID3 test');
        $this->setUser($student);
        $this->assertSame('audio/mpeg', flow_embed::find((int) $course->id, $cmid)['type']);
    }

    /**
     * A file that a browser cannot show, or that could run, is not passed: the app falls back to the overlay.
     */
    public function test_other_files_are_unsupported(): void {
        foreach (['notes.docx', 'page.html', 'drawing.svg', 'bundle.zip'] as $name) {
            [$course, $cmid, $student] = $this->resource_with($name, 'x');
            $this->setUser($student);
            $this->assertSame(flow_activities::UNSUPPORTED, flow_embed::find((int) $course->id, $cmid)['error'], $name);
        }
    }

    /**
     * Only a file resource: a page or a link is not a file.
     */
    public function test_other_modules_are_unsupported(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['format' => 'rumbos']);
        $student = $gen->create_user();
        $gen->enrol_user($student->id, $course->id, 'student');
        $this->setAdminUser();
        $page = $gen->create_module('page', ['course' => $course->id]);
        $url = $gen->create_module('url', ['course' => $course->id]);
        $this->setUser($student);
        $this->assertSame(flow_activities::UNSUPPORTED, flow_embed::find((int) $course->id, (int) $page->cmid)['error']);
        $this->assertSame(flow_activities::UNSUPPORTED, flow_embed::find((int) $course->id, (int) $url->cmid)['error']);
    }

    /**
     * The access rules are the ones of opening the activity: hidden is forbidden, another course is not found.
     */
    public function test_access_is_that_of_opening_the_activity(): void {
        [$course, $cmid, $student] = $this->resource_with('cartilla.pdf');
        $other = $this->getDataGenerator()->create_course(['format' => 'rumbos']);
        $this->setUser($student);
        $this->assertSame(flow_activities::NOT_FOUND, flow_embed::find((int) $other->id, $cmid)['error']);
        $this->assertSame(flow_activities::NOT_FOUND, flow_embed::find((int) $course->id, $cmid + 1000)['error']);

        $this->setAdminUser();
        set_coursemodule_visible($cmid, 0);
        $this->setUser($student);
        $this->assertSame(flow_activities::FORBIDDEN, flow_embed::find((int) $course->id, $cmid)['error']);
    }
}
