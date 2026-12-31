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

/**
 * Exam accommodations: a teacher gives one student more time, or an exam without listening.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require_once(__DIR__ . '/../../../config.php');

use format_rumbos\form\accommodation_form;
use format_rumbos\local\accommodation;

$perpage = 50;

$courseid = required_param('id', PARAM_INT);
$userid = optional_param('userid', 0, PARAM_INT);
$search = trim(optional_param('search', '', PARAM_NOTAGS));
$page = max(0, optional_param('page', 0, PARAM_INT));

$course = get_course($courseid);
require_login($course);
$context = \core\context\course::instance($courseid);
require_capability(accommodation::CAPABILITY, $context);
if (course_get_format($course)->get_format() !== 'rumbos') {
    throw new moodle_exception('errornotrumbos', 'format_rumbos');
}

$listurl = new moodle_url('/course/format/rumbos/accommodations.php', ['id' => $courseid]);
$PAGE->set_url($userid ? new moodle_url($listurl, ['userid' => $userid]) : $listurl);
$PAGE->set_pagelayout('incourse');
$PAGE->set_title(get_string('accommodations', 'format_rumbos'));
$PAGE->set_heading(format_string($course->fullname, true, ['context' => $context]));

if ($userid) {
    if (!accommodation::can_grant_to($course, $userid)) {
        throw new moodle_exception('invaliduser');
    }
    $granted = accommodation::get($courseid, $userid);
    $form = new accommodation_form();
    $form->set_data(['id' => $courseid, 'userid' => $userid] + $granted);
    if ($form->is_cancelled()) {
        redirect($listurl);
    }
    if ($data = $form->get_data()) {
        // With the site's switch off the box is not shown, and what it said is kept.
        $nolistening = accommodation::allows_no_listening() ? !empty($data->nolistening) : $granted['nolistening'];
        accommodation::set($courseid, $userid, (int) $data->extratime, $nolistening);
        redirect($listurl, get_string('changessaved'), null, \core\output\notification::NOTIFY_SUCCESS);
    }
    echo $OUTPUT->header();
    echo $OUTPUT->heading(get_string('accommodations_for', 'format_rumbos', fullname(core_user::get_user($userid))));
    echo html_writer::tag('p', get_string('accommodations_when', 'format_rumbos'));
    $form->display();
    echo $OUTPUT->footer();
    return;
}

[$students, $total] = accommodation::students($course, $search, $page, $perpage);

echo $OUTPUT->header();
echo $OUTPUT->heading(get_string('accommodations', 'format_rumbos'));
echo html_writer::tag('p', get_string('accommodations_intro', 'format_rumbos'));
groups_print_course_menu($course, $listurl);

echo html_writer::start_tag('form', ['method' => 'get', 'action' => $listurl->out_omit_querystring(), 'class' => 'mb-3']);
echo html_writer::empty_tag('input', ['type' => 'hidden', 'name' => 'id', 'value' => $courseid]);
echo html_writer::label(get_string('accommodations_search', 'format_rumbos'), 'accommodations-search', true, ['class' => 'me-2']);
echo html_writer::empty_tag('input', [
    'type' => 'text', 'name' => 'search', 'id' => 'accommodations-search', 'value' => $search,
    'class' => 'form-control d-inline-block w-auto me-2',
]);
echo html_writer::tag('button', get_string('search'), ['type' => 'submit', 'class' => 'btn btn-secondary']);
echo html_writer::end_tag('form');

if (!$students) {
    echo $OUTPUT->notification(get_string('nousersfound'), \core\output\notification::NOTIFY_INFO, false);
} else {
    $showlistening = accommodation::allows_no_listening();
    $table = new html_table();
    $table->caption = get_string('accommodations', 'format_rumbos');
    $table->captionhide = true;
    $table->head = [get_string('fullname'), get_string('accommodations_extratime', 'format_rumbos')];
    if ($showlistening) {
        $table->head[] = get_string('accommodations_nolistening', 'format_rumbos');
    }
    $table->head[] = get_string('actions');
    foreach ($students as $student) {
        $name = fullname($student);
        $row = [
            s($name),
            $student->extratime
                ? get_string('accommodations_more', 'format_rumbos', (int) $student->extratime)
                : get_string('none'),
        ];
        if ($showlistening) {
            $row[] = $student->nolistening ? get_string('yes') : get_string('no');
        }
        $row[] = html_writer::link(
            new moodle_url($listurl, ['userid' => $student->id]),
            get_string('edit'),
            ['aria-label' => get_string('accommodations_edit', 'format_rumbos', $name)]
        );
        $table->data[] = $row;
    }
    echo html_writer::table($table);
    echo $OUTPUT->paging_bar($total, $page, $perpage, new moodle_url($listurl, ['search' => $search]));
}
echo $OUTPUT->footer();
