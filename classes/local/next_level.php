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

/**
 * The course a student goes on to when they finish a level.
 *
 * The author may name it in the map; otherwise it is the course after this one in the site's chain of levels. Either way it is
 * offered only to a user who can enter it now, or enrol in it by themselves, and only while the level gate, when it is on, is
 * open for them.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class next_level {
    /**
     * The next course of a user, or null when there is none they can enter.
     *
     * Why there is none is not said: whether a course exists is not for everyone to know.
     *
     * @param int $courseid The level the user is finishing.
     * @param int $wantedid The course the map's author named, 0 to follow the chain.
     * @param int $userid
     * @return \stdClass|null The course record.
     */
    public static function resolve(int $courseid, int $wantedid, int $userid): ?\stdClass {
        global $DB;

        $course = $wantedid > 0
            ? $DB->get_record('course', ['id' => $wantedid])
            : self::successor($courseid);
        if (!$course || (int) $course->id === $courseid || (int) $course->id === (int) SITEID) {
            return null;
        }
        // A course that only lets guests look around is not a level they can do.
        $enters = access::can_use(context_course::instance($course->id), $userid)
            ? can_access_course($course, $userid, '', true)
            : self::can_enrol($course, $userid);
        if (!$enters) {
            return null;
        }
        return level_gate::check((int) $course->id, $userid)->is_open() ? $course : null;
    }

    /**
     * Whether the user can enrol in a course by themselves, without a key. Its page takes them to do it.
     *
     * @param \stdClass $course
     * @param int $userid
     * @return bool Always false for another user than the current one: Moodle only answers for them.
     */
    private static function can_enrol(\stdClass $course, int $userid): bool {
        global $CFG, $USER;
        require_once($CFG->libdir . '/enrollib.php');

        if ($userid !== (int) $USER->id || !\core_course_category::can_view_course_info($course)) {
            return false;
        }
        foreach (enrol_get_instances($course->id, true) as $instance) {
            // The name of a course that asks for a key is not given to who may not have it.
            if ((string) $instance->password === '' && enrol_get_plugin($instance->enrol)?->can_self_enrol($instance) === true) {
                return true;
            }
        }
        return false;
    }

    /**
     * The course after this one in the chain.
     *
     * @param int $courseid
     * @return \stdClass|null Null for the last level, a course outside the chain, or an ID number that is not of one course.
     */
    private static function successor(int $courseid): ?\stdClass {
        global $DB;

        $idnumber = level_chain::successor(config::get_level_chain(), (string) get_course($courseid)->idnumber);
        if ($idnumber === null) {
            return null;
        }
        $found = $DB->get_records('course', ['idnumber' => $idnumber]);
        return count($found) === 1 ? reset($found) : null;
    }
}
