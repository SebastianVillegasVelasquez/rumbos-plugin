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
 * Tests for the user preference that remembers the map tour, and the function that writes it.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[\PHPUnit\Framework\Attributes\CoversClass(map_tour::class)]
#[\PHPUnit\Framework\Attributes\CoversClass(\format_rumbos\external\set_map_tour::class)]
final class map_tour_test extends \advanced_testcase {
    /**
     * A user who never saw the tour has 0; recording stores it, and it never goes down.
     */
    public function test_record_stores_the_version_and_never_lowers_it(): void {
        $this->resetAfterTest();
        $this->setUser($this->getDataGenerator()->create_user());

        $this->assertSame(0, map_tour::done_version());
        map_tour::record(2);
        $this->assertSame(2, map_tour::done_version());
        map_tour::record(1);
        $this->assertSame(2, map_tour::done_version());
        map_tour::record(3);
        $this->assertSame(3, map_tour::done_version());
    }

    /**
     * Versions outside 1..MAX_VERSION are refused and nothing is stored.
     */
    public function test_record_refuses_versions_out_of_range(): void {
        $this->resetAfterTest();
        $this->setUser($this->getDataGenerator()->create_user());

        foreach ([0, -1, map_tour::MAX_VERSION + 1] as $version) {
            try {
                map_tour::record($version);
                $this->fail("Version $version should have been refused");
            } catch (\invalid_parameter_exception $e) {
                $this->assertSame(0, map_tour::done_version());
            }
        }
    }

    /**
     * The preference belongs to the user: another user still has not seen the tour.
     */
    public function test_each_user_has_their_own_value(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $first = $gen->create_user();
        $second = $gen->create_user();

        $this->setUser($first);
        map_tour::record(1);
        $this->setUser($second);
        $this->assertSame(0, map_tour::done_version());
    }

    /**
     * An enrolled student can record it through the web service; a user outside the course cannot.
     */
    public function test_the_web_service_needs_access_to_the_course(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['format' => 'rumbos']);
        $student = $gen->create_user();
        $outsider = $gen->create_user();
        $gen->enrol_user($student->id, $course->id, 'student');

        $this->setUser($student);
        $result = \format_rumbos\external\set_map_tour::execute((int) $course->id, 1);
        $result = \core_external\external_api::clean_returnvalue(
            \format_rumbos\external\set_map_tour::execute_returns(),
            $result
        );
        $this->assertSame(1, $result['version']);
        $this->assertSame(1, map_tour::done_version());

        $this->setUser($outsider);
        $this->expectException(\moodle_exception::class);
        \format_rumbos\external\set_map_tour::execute((int) $course->id, 1);
    }
}
