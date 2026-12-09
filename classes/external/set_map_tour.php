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
use format_rumbos\local\map_tour;

/**
 * Remembers, for the current user, that they finished or skipped the map's guided tour.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class set_map_tour extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
            'version' => new external_value(PARAM_INT, 'Version of the tour that was finished or skipped'),
        ]);
    }

    /**
     * Records the version for the current user.
     *
     * @param int $courseid
     * @param int $version
     * @return array
     */
    public static function execute(int $courseid, int $version): array {
        $params = self::validate_parameters(self::execute_parameters(), ['courseid' => $courseid, 'version' => $version]);
        $context = context_course::instance($params['courseid']);
        self::validate_context($context);
        if (!access::can_use($context)) {
            throw new \required_capability_exception($context, 'format/rumbos:editmap', 'nopermissions', '');
        }

        map_tour::record($params['version']);
        return ['version' => map_tour::done_version()];
    }

    /**
     * Return structure.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'version' => new external_value(PARAM_INT, 'The tour version now stored for the user'),
        ]);
    }
}
