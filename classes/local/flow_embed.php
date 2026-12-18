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

use core\context\module as context_module;

defined('MOODLE_INTERNAL') || die();

/**
 * Which file of a resource the app may be given to show inside its own page (host contract v5.15).
 *
 * The overlay loads an address of Moodle and the app never sees it. The embedded view is different: the app shows the
 * file itself, so the host reads the bytes (same origin, with the student's session) and passes them on. A pluginfile
 * address cannot be framed by the app: it lives on another site, so the session cookie does not go with it, and
 * Moodle's own pages refuse to be framed by it. This class decides what may be passed; the page that sends it is
 * embed.php and the message that carries it is documented in docs/HOST-CONTRACT.md.
 *
 * Only a file resource, and only a PDF, an audio file or a web image, up to {@see self::MAX_BYTES}. Anything else is
 * not an error of the student's: the app falls back to the overlay.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class flow_embed {
    /** @var int The most bytes of a file passed to the app (it holds them in memory). */
    public const MAX_BYTES = 33554432;

    /** @var string Reply when the file is bigger than {@see self::MAX_BYTES}. */
    public const TOO_LARGE = 'too_large';

    /**
     * What Moodle may call a file, mapped to the one type the app is told. Anything not listed is not embedded.
     *
     * @var string[]
     */
    public const MIME_TYPES = [
        'application/pdf' => 'application/pdf',
        'audio/mpeg' => 'audio/mpeg',
        'audio/mp3' => 'audio/mpeg',
        'audio/mp4' => 'audio/mp4',
        'audio/x-m4a' => 'audio/mp4',
        'audio/aac' => 'audio/aac',
        'audio/ogg' => 'audio/ogg',
        'audio/wav' => 'audio/wav',
        'audio/x-wav' => 'audio/wav',
        'image/png' => 'image/png',
        'image/jpeg' => 'image/jpeg',
        'image/gif' => 'image/gif',
        'image/webp' => 'image/webp',
    ];

    /**
     * The type the app is told for a file, or null when the file is not one to embed.
     *
     * @param string $mimetype What Moodle says the file is.
     * @return string|null
     */
    public static function canonical_type(string $mimetype): ?string {
        return self::MIME_TYPES[strtolower(trim($mimetype))] ?? null;
    }

    /**
     * Decides whether the current user may be given the file of a resource, and which.
     *
     * The access rules are those of opening the activity ({@see flow_activities::resolve()}): the module is in this
     * course, visible to this user and viewable by them. Then the module must be a file resource whose main file is of
     * a type that can be embedded and small enough.
     *
     * @param int $courseid
     * @param int $cmid
     * @return array Either ['file' => \stored_file, 'type' => string, 'cm' => \cm_info] or ['error' => a reason].
     */
    public static function find(int $courseid, int $cmid): array {
        $opened = flow_activities::resolve($courseid, $cmid);
        if (isset($opened['error'])) {
            return ['error' => $opened['error']];
        }
        if ($opened['modname'] !== 'resource') {
            return ['error' => flow_activities::UNSUPPORTED];
        }
        $cm = get_fast_modinfo($courseid)->get_cm($cmid);
        $file = resource_inline::main_file(context_module::instance($cm->id));
        $type = $file === null ? null : self::canonical_type($file->get_mimetype());
        if ($type === null) {
            return ['error' => flow_activities::UNSUPPORTED];
        }
        if ($file->get_filesize() > self::MAX_BYTES) {
            return ['error' => self::TOO_LARGE];
        }
        return ['file' => $file, 'type' => $type, 'cm' => $cm];
    }
}
