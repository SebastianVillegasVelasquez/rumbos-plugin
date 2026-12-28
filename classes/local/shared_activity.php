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
 * Activities that are the same in several courses and are done once per student.
 *
 * The first module of the Academia ("Unidad 0 · Pilares transversales") is one SCORM package, uploaded to every course with
 * the same ID number. A student who completed it in one course must not be asked for it again in another. Moodle has no
 * notion of that, so the administrator lists the ID numbers that mean the same content everywhere, and this looks for the
 * student's completion of the same module type and ID number in any other course.
 *
 * The list is explicit because ID numbers are only unique inside a course: most courses have a "U1M1S", each with its own
 * content.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class shared_activity {
    /** @var string ID number of the shared first module of the Academia. */
    public const DEFAULT_CODES = 'U0M1S';

    /**
     * Whether an activity is one of the shared ones.
     *
     * @param \cm_info $cm
     * @return bool
     */
    public static function is_shared(\cm_info $cm): bool {
        return (string) $cm->idnumber !== '' && in_array((string) $cm->idnumber, config::get_shared_activity_codes(), true);
    }

    /**
     * The activities of a course that the user already completed in another course.
     *
     * One query for the whole course, and none when the course has no shared activity.
     *
     * @param \course_modinfo $modinfo
     * @param int $userid
     * @return array<int, true> Keyed by course module id of this course.
     */
    public static function completed_elsewhere(\course_modinfo $modinfo, int $userid): array {
        global $DB;

        $shared = array_filter($modinfo->get_cms(), [self::class, 'is_shared']);
        if (!$shared || isguestuser($userid)) {
            return [];
        }

        [$insql, $params] = $DB->get_in_or_equal(
            array_values(array_unique(array_map(static fn($cm) => (string) $cm->idnumber, $shared))),
            SQL_PARAMS_NAMED
        );
        $params += [
            'userid' => $userid,
            'courseid' => $modinfo->get_course_id(),
            'complete' => COMPLETION_COMPLETE,
            'pass' => COMPLETION_COMPLETE_PASS,
        ];
        $rows = $DB->get_records_sql(
            "SELECT cm.id, cm.idnumber, m.name AS modname
               FROM {course_modules_completion} cmc
               JOIN {course_modules} cm ON cm.id = cmc.coursemoduleid
               JOIN {modules} m ON m.id = cm.module
              WHERE cmc.userid = :userid
                    AND cmc.completionstate IN (:complete, :pass)
                    AND cm.course <> :courseid
                    AND cm.idnumber $insql",
            $params
        );
        $done = [];
        foreach ($rows as $row) {
            $done[$row->modname . '/' . $row->idnumber] = true;
        }

        $found = [];
        foreach ($shared as $cm) {
            if (isset($done[$cm->modname . '/' . $cm->idnumber])) {
                $found[(int) $cm->id] = true;
            }
        }
        return $found;
    }
}
