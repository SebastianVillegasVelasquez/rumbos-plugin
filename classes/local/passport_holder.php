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

use context;

/**
 * Who the passport stamp belongs to: the viewer's name and when they completed the course.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class passport_holder {
    /**
     * The current user's passport data for a course (host contract v5.16).
     *
     * @param int $courseid The course.
     * @param context $context The course context.
     * @return array{userName: string, courseCompletedAt: ?string} Name as plain text (empty for a guest) and
     *     completion time as ISO-8601 UTC (null while the course is not complete).
     */
    public static function for_course(int $courseid, context $context): array {
        global $DB, $USER;

        if (!isloggedin() || isguestuser()) {
            return ['userName' => '', 'courseCompletedAt' => null];
        }
        $time = (int) $DB->get_field('course_completions', 'timecompleted', ['course' => $courseid, 'userid' => $USER->id]);
        return [
            'userName' => course_name::for_host(fullname($USER), $context),
            'courseCompletedAt' => $time > 0 ? gmdate('Y-m-d\TH:i:s\Z', $time) : null,
        ];
    }
}
