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
 * What a teacher grants one student for the Rumbos exams of a course: more time, and an exam without listening.
 *
 * No row means nothing granted, which is everybody's case until someone with the capability says otherwise. The launch
 * assertion carries it, signed, and the Rumbos service applies it to the next exam the student starts.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class accommodation {
    /** @var string The table. */
    public const TABLE = 'format_rumbos_accommodation';

    /** @var string Who may grant them. */
    public const CAPABILITY = 'format/rumbos:manageaccommodations';

    /** @var int[] The percents of more time that can be granted. The service accepts 0 to 100. */
    public const EXTRA_TIMES = [0, 25, 50, 100];

    /**
     * Whether the site lets teachers grant an exam without listening: the academic area's decision, off by default.
     *
     * @return bool
     */
    public static function allows_no_listening(): bool {
        return (bool) get_config('format_rumbos', 'allownolistening');
    }

    /**
     * What a student has in a course.
     *
     * @param int $courseid
     * @param int $userid
     * @return array{extratime: int, nolistening: bool}
     */
    public static function get(int $courseid, int $userid): array {
        global $DB;

        $row = $DB->get_record(self::TABLE, ['courseid' => $courseid, 'userid' => $userid]);
        return [
            'extratime' => $row ? (int) $row->extratime : 0,
            'nolistening' => $row && $row->nolistening,
        ];
    }

    /**
     * Grants, changes or withdraws (0 and false) what a student has, and records who did it.
     *
     * @param int $courseid
     * @param int $userid
     * @param int $extratime One of {@see self::EXTRA_TIMES}.
     * @param bool $nolistening
     */
    public static function set(int $courseid, int $userid, int $extratime, bool $nolistening): void {
        global $DB, $USER;

        if (!in_array($extratime, self::EXTRA_TIMES, true)) {
            throw new \coding_exception('Unknown extra time');
        }
        if (self::get($courseid, $userid) === ['extratime' => $extratime, 'nolistening' => $nolistening]) {
            return;
        }
        $transaction = $DB->start_delegated_transaction();
        $DB->delete_records(self::TABLE, ['courseid' => $courseid, 'userid' => $userid]);
        if ($extratime || $nolistening) {
            $DB->insert_record(self::TABLE, (object) [
                'courseid' => $courseid,
                'userid' => $userid,
                'extratime' => $extratime,
                'nolistening' => (int) $nolistening,
                'usermodified' => $USER->id,
                'timemodified' => time(),
            ]);
        }
        \format_rumbos\event\accommodation_updated::create([
            'context' => \core\context\course::instance($courseid),
            'relateduserid' => $userid,
            'other' => ['extratime' => $extratime, 'nolistening' => (int) $nolistening],
        ])->trigger();
        $transaction->allow_commit();
    }

    /**
     * The claims of the launch assertion: none for a student who has nothing granted.
     *
     * @param int $courseid
     * @param int $userid
     * @return array
     */
    public static function claims(int $courseid, int $userid): array {
        $granted = self::get($courseid, $userid);
        $claims = [];
        if ($granted['extratime']) {
            $claims['exam_extra_time'] = $granted['extratime'];
        }
        if ($granted['nolistening'] && self::allows_no_listening()) {
            $claims['exam_no_listening'] = true;
        }
        return $claims;
    }

    /**
     * One page of the students of a course, with what each one has. Staff who edit the map only preview the exams.
     *
     * @param \stdClass $course
     * @param string $search Part of the name; empty for everybody.
     * @param int $page From 0.
     * @param int $perpage
     * @return array{0: \stdClass[], 1: int} The students and how many there are in all.
     */
    public static function students(\stdClass $course, string $search, int $page, int $perpage): array {
        global $DB;

        $context = \core\context\course::instance($course->id);
        $group = groups_get_course_group($course, true);
        if (!$group && !self::sees_all_groups($course, $context)) {
            return [[], 0];
        }
        [$enrolled, $params] = get_enrolled_sql($context, '', (int) $group, true);
        [$staff, $staffparams] = get_enrolled_sql($context, 'format/rumbos:editmap');
        $where = "u.id IN ($enrolled) AND u.id NOT IN ($staff)";
        $params += $staffparams + ['courseid' => $course->id];
        if ($search !== '') {
            $where .= ' AND ' . $DB->sql_like($DB->sql_fullname('u.firstname', 'u.lastname'), ':search', false, false);
            $params['search'] = '%' . $DB->sql_like_escape($search) . '%';
        }
        $names = \core_user\fields::for_name()->get_sql('u')->selects;
        $students = $DB->get_records_sql(
            "SELECT u.id $names, a.extratime, a.nolistening
               FROM {user} u
          LEFT JOIN {" . self::TABLE . "} a ON a.userid = u.id AND a.courseid = :courseid
              WHERE $where
           ORDER BY u.lastname, u.firstname, u.id",
            $params,
            $page * $perpage,
            $perpage
        );
        unset($params['courseid']);
        return [$students, $DB->count_records_sql("SELECT COUNT(1) FROM {user} u WHERE $where", $params)];
    }

    /**
     * Whether the current user may decide for a student: one of the course, of a group they can see, who is not staff.
     *
     * @param \stdClass $course
     * @param int $userid
     * @return bool
     */
    public static function can_grant_to(\stdClass $course, int $userid): bool {
        $context = \core\context\course::instance($course->id);
        return is_enrolled($context, $userid, '', true)
            && !has_capability('format/rumbos:editmap', $context, $userid)
            && groups_user_groups_visible($course, $userid);
    }

    /**
     * Whether the current user sees the students of every group.
     *
     * @param \stdClass $course
     * @param \core\context\course $context
     * @return bool
     */
    private static function sees_all_groups(\stdClass $course, \core\context\course $context): bool {
        return groups_get_course_groupmode($course) != SEPARATEGROUPS
            || has_capability('moodle/site:accessallgroups', $context);
    }

    /**
     * Forgets a course.
     *
     * @param int $courseid
     */
    public static function delete_for_course(int $courseid): void {
        global $DB;
        $DB->delete_records(self::TABLE, ['courseid' => $courseid]);
    }

    /**
     * Forgets a user, in one course or in all, and that they granted anything to others.
     *
     * @param int $userid
     * @param int|null $courseid
     */
    public static function delete_for_user(int $userid, ?int $courseid = null): void {
        global $DB;
        $where = $courseid === null ? [] : ['courseid' => $courseid];
        $DB->delete_records(self::TABLE, ['userid' => $userid] + $where);
        $DB->set_field(self::TABLE, 'usermodified', 0, ['usermodified' => $userid] + $where);
    }
}
