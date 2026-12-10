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
 * Which version of the map's guided tour the current user has finished or skipped.
 *
 * It is a Moodle user preference, so it follows the user across browsers and devices and needs no table.
 * The app asks for the tour again only when its version is higher than the one stored here, so a redesigned
 * tour can be shown once more.
 *
 * @package    format_rumbos
 * @copyright  2026 OBJ Digital
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class map_tour {
    /** @var string Name of the user preference. */
    public const PREFERENCE = 'format_rumbos_map_tour';

    /** @var int Highest tour version that can be recorded. */
    public const MAX_VERSION = 99;

    /**
     * The tour version the current user last finished or skipped; 0 when never.
     *
     * @return int
     */
    public static function done_version(): int {
        return max(0, min(self::MAX_VERSION, (int) get_user_preferences(self::PREFERENCE, 0)));
    }

    /**
     * Records that the current user finished or skipped a tour version. It never goes down.
     *
     * @param int $version
     * @throws \invalid_parameter_exception When the version is outside 1..MAX_VERSION.
     */
    public static function record(int $version): void {
        if ($version < 1 || $version > self::MAX_VERSION) {
            throw new \invalid_parameter_exception('The tour version must be between 1 and ' . self::MAX_VERSION);
        }
        if ($version > self::done_version()) {
            set_user_preference(self::PREFERENCE, $version);
        }
    }
}
