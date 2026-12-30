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

use core\context\course as context_course;
use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_single_structure;
use core_external\external_value;
use format_rumbos\local\access;
use format_rumbos\local\next_level;

/**
 * External function the host calls to know which course follows this level, for the current user.
 *
 * The address is built by Moodle and stays in the host: the app is told only the name, and asks the host to go there.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_next_level extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
            'nextcourseid' => new external_value(PARAM_INT, 'The course the map names, 0 to follow the chain of levels'),
        ]);
    }

    /**
     * Finds the next course of the current user.
     *
     * @param int $courseid
     * @param int $nextcourseid
     * @return array
     */
    public static function execute(int $courseid, int $nextcourseid): array {
        global $USER;

        $params = self::validate_parameters(
            self::execute_parameters(),
            ['courseid' => $courseid, 'nextcourseid' => $nextcourseid]
        );
        $context = context_course::instance($params['courseid']);
        self::validate_context($context);

        $next = access::can_use($context)
            ? next_level::resolve($params['courseid'], $params['nextcourseid'], (int) $USER->id)
            : null;
        if ($next === null) {
            return ['available' => false, 'id' => 0, 'name' => '', 'url' => ''];
        }
        $name = format_string($next->fullname, true, ['context' => context_course::instance($next->id), 'escape' => false]);
        return [
            'available' => true,
            'id' => (int) $next->id,
            'name' => trim(strip_tags($name)),
            'url' => (new \core\url('/course/view.php', ['id' => $next->id]))->out(false),
        ];
    }

    /**
     * Return structure.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'available' => new external_value(PARAM_BOOL, 'Whether there is a next course the user can enter or enrol in now'),
            'id' => new external_value(PARAM_INT, 'Course id, 0 when there is none'),
            'name' => new external_value(PARAM_TEXT, 'Name of the course as plain text, empty when there is none'),
            'url' => new external_value(PARAM_URL, 'Address of the course, empty when there is none'),
        ]);
    }
}
