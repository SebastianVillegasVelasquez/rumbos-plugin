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
 * Gives the host the bytes of a file resource, so the app can show it inside its own page (host contract v5.15).
 *
 * Only the host calls it (same origin, with the student's session and sesskey, by fetch); the app never gets an address
 * for it. The checks are Moodle's, through {@see \format_rumbos\local\flow_embed::find()}. A successful answer is
 * what opening the resource is: it records the view (resource_view(), Moodle's own record and completion on view), as
 * resource.php does for the overlay. Nothing here marks anything complete by itself.
 *
 * Answers: 200 with the file; 403 for a user who may not (or no session); 404 for an unknown or other-course module;
 * 415 for a file that cannot be embedded; 413 for one over the limit; 400 for a bad request.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

define('NO_DEBUG_DISPLAY', true);

// The login check is made below by hand: this answers a fetch, so it must refuse with a status, not redirect to a login page.
// phpcs:ignore moodle.Files.RequireLogin.Missing
require(__DIR__ . '/../../../config.php');
require_once($CFG->dirroot . '/mod/resource/lib.php');
require_once($CFG->libdir . '/completionlib.php');

use core\context\course as context_course;
use format_rumbos\local\access;
use format_rumbos\local\flow_activities;
use format_rumbos\local\flow_embed;

// Ends the request with a status and no body the app could take for a file.
$refuse = static function (int $status): never {
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    echo 'Not available';
    die();
};

$id = optional_param('id', 0, PARAM_INT);
if ($id <= 0 || !confirm_sesskey(optional_param('sesskey', '', PARAM_RAW))) {
    $refuse(400);
}
if (!isloggedin() || isguestuser()) {
    $refuse(403);
}
try {
    // Of any module: a link or a page is in the course, so it is not "not found" but a type that cannot be embedded, which
    // the app answers by opening the activity over the page.
    [$course, $cm] = get_course_and_cm_from_cmid($id);
} catch (\moodle_exception $e) {
    $refuse(404);
}
$coursecontext = context_course::instance($course->id);
if ($course->format !== 'rumbos' || !access::can_use($coursecontext)) {
    $refuse(403);
}

$found = flow_embed::find((int) $course->id, (int) $cm->id);
if (isset($found['error'])) {
    $refuse([
        flow_activities::NOT_FOUND => 404,
        flow_activities::FORBIDDEN => 403,
        flow_activities::UNSUPPORTED => 415,
        flow_embed::TOO_LARGE => 413,
    ][$found['error']] ?? 404);
}

/** @var \stored_file $file */
$file = $found['file'];
$resource = $DB->get_record('resource', ['id' => $cm->instance], '*', MUST_EXIST);
resource_view($resource, $course, $cm, \core\context\module::instance($cm->id));

// Release the session lock before a long body, then send the bytes with a type the browser may not guess at.
\core\session\manager::write_close();
header('Content-Type: ' . $found['type']);
header('Content-Length: ' . $file->get_filesize());
header('Content-Disposition: attachment');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('X-Rumbos-File-Name: ' . rawurlencode($file->get_filename()));
$file->readfile();
die();
