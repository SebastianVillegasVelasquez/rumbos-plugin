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

namespace format_rumbos\event;

/**
 * Someone granted, changed or withdrew the exam accommodations of a student: who did it, to whom and what.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class accommodation_updated extends \core\event\base {
    /**
     * Initialises the event.
     */
    protected function init(): void {
        $this->data['crud'] = 'u';
        $this->data['edulevel'] = self::LEVEL_TEACHING;
    }

    /**
     * Name of the event.
     *
     * @return string
     */
    public static function get_name(): string {
        return get_string('eventaccommodationupdated', 'format_rumbos');
    }

    /**
     * Description for the logs.
     *
     * @return string
     */
    public function get_description(): string {
        $listening = $this->other['nolistening'] ? 'without' : 'with';
        return "The user with id '{$this->userid}' set the Rumbos exams of the user with id '{$this->relateduserid}' to " .
            "{$this->other['extratime']}% more time, {$listening} the listening section.";
    }

    /**
     * The page where it is changed.
     *
     * @return \moodle_url
     */
    public function get_url(): \moodle_url {
        return new \moodle_url('/course/format/rumbos/accommodations.php', ['id' => $this->courseid]);
    }

    /**
     * Checks the data.
     */
    protected function validate_data(): void {
        parent::validate_data();
        if (empty($this->relateduserid) || !isset($this->other['extratime'], $this->other['nolistening'])) {
            throw new \coding_exception('The relateduserid, the extratime and the nolistening are required.');
        }
    }

    /**
     * The other data holds no Moodle ids.
     *
     * @return false
     */
    public static function get_other_mapping(): bool {
        return false;
    }
}
