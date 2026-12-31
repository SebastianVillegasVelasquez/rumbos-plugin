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

namespace format_rumbos\form;

use format_rumbos\local\accommodation;

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/formslib.php');

/**
 * What one student has for the Rumbos exams.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class accommodation_form extends \moodleform {
    /**
     * The fields.
     */
    protected function definition() {
        $mform = $this->_form;
        foreach (['id', 'userid'] as $name) {
            $mform->addElement('hidden', $name);
            $mform->setType($name, PARAM_INT);
        }
        $times = [];
        foreach (accommodation::EXTRA_TIMES as $percent) {
            $times[$percent] = $percent ? get_string('accommodations_more', 'format_rumbos', $percent) : get_string('none');
        }
        $mform->addElement('select', 'extratime', get_string('accommodations_extratime', 'format_rumbos'), $times);
        if (accommodation::allows_no_listening()) {
            $mform->addElement(
                'advcheckbox',
                'nolistening',
                get_string('accommodations_nolistening', 'format_rumbos'),
                get_string('accommodations_nolistening_desc', 'format_rumbos')
            );
        }
        $this->add_action_buttons();
    }
}
