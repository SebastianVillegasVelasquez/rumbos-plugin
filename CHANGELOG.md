# Changelog

## 0.9.16

- One accessibility bar: the site's own bar stays in sight over the full screen map, the activities (SCORM packages among them) and the
  tutor. On a phone it folds into a handle at the edge there. Text size and contrast also change at once in an open activity page.
  It needs an app that then draws no bar of its own; with an older one the two overlap in full screen.

## 0.9.15

- Exam accommodations: a teacher can give one student 25%, 50% or 100% more time in the Rumbos exams, from "Exam accommodations" in the
  course menu. If the site allows it (a new setting, off by default), also an exam without the listening section. They apply to the
  next exam the student starts. It needs a service that reads the two new claims; an older one ignores them. Nobody has one until it
  is granted.

## 0.9.14

- Level prerequisites: a closed level closes its activities too. The course page no longer lists them, and their direct addresses
  send the student back to the course page, which says which level to complete first.
- The button of that message is readable on themes that darken the links of an alert.

## 0.9.13

- Automatic height: where the window limits the height, the map is up to 8% wider than its proportions, to use some of the free room at
  its sides. It is as tall as before. It needs an app that draws the map that much wider; an older one leaves a thin strip at each side.

## 0.9.12

- Full screen: the exit is a bare X with no box around it. It takes the same place and the same 44 px to press.

## 0.9.11

- Each activity of the course state says `started: true` when the student has been in it and has not completed it, so the app can
  offer "Continue" instead of "Start". Contract v5.19, additive.

## 0.9.10

- Full screen: the bar above the map is gone and the map takes the whole height. The exit is a button that floats over the
  top-right corner. It needs an app that keeps that corner free in its exams; with an older one the button can cover the clock.

## 0.9.9

- Automatic height: the map is never taller than the window. In a low window it gets narrower, keeping its proportions, so the
  whole level and its buttons are in sight at once.

## 0.9.8

- Full screen: the site theme's accessibility bar is hidden now. The rule of 0.9.7 named a class the bar does not have.

## 0.9.7

- A file shown inside the app may be up to 64 MiB, from 32. It needs an app that takes that size; an older one opens a bigger file
  in the overlay, as before.
- Full screen: the site theme's accessibility bar no longer covers the app's own, which has the same buttons.
- A link in a flow (the audiobook of the closing) opens over the page again. The app was told it was no longer in the course.

## 0.9.6

- The next level is also offered to a student who is not enrolled in it but can enrol by themselves without a key: the course
  page takes them to the enrolment. Hidden courses, courses with a key and courses only open to guests are still not named.

## 0.9.5

- The end of a level can take the student to the next one (host contract v5.18). The app names the course the map's author
  chose, or none to follow the "Chain of levels" setting; new web service `format_rumbos_get_next_level` answers only with a
  course the student can enter now, and the host builds the address. Run the site upgrade after installing.

## 0.9.4

- An activity shared by several courses is asked for once per student (host contract v5.17). New setting "Activities done
  once per student" (`sharedactivities`, default `U0M1S`); each activity of the course state carries `completedElsewhere: true`
  when the student completed the same one in another course. Shared activities are left out of the auto-completion on a pass.

## 0.9.3

- The app receives the viewer's full name and course completion date for the passport stamp (host contract v5.16).

## 0.9.2

- Full screen: the exit is a labelled button in a bar above the app, instead of a cross over it.

## 0.9.1

- The site theme's text size and high contrast reach the Rumbos app and the activity and SCORM frames.

## Unreleased

Not released: there is no tag after `v0.2.0`, and everything under this heading, host contract v5.13 included, is only in
the source. `version.php` already says `0.9.0` (`2026112701`). What releasing it needs is in
[docs/RELEASE.md](docs/RELEASE.md#releasing-what-is-unreleased-now).

### Added

- **The file of a resource can be shown inside the app's own page (host contract v5.15).** New `capabilities.embed`, new
  page `embed.php` (login, sesskey and the checks of opening the activity; records the view as `resource.php` does) and new
  messages `rumbos:activity-embed`, `rumbos:activity-embed-done`, `rumbos:host-activity-embedded` (the bytes of a PDF, audio or
  image up to 32 MiB, transferred) and `rumbos:host-activity-embed-failed`. Without it, or for anything it cannot pass, the app
  keeps using the overlay. No new database field or web service: `version.php` is unchanged.
- **Brújula is a button of the map, not a bubble over it (host contract v5.14).** On a Rumbos course page the host hides
  the Brújula icon, which covered the map's bottom-right buttons, and the app offers Brújula in its toolbox. The host
  opens and minimizes the panel through the attribute and the events documented in `local_brujula`; nothing changes
  when Brújula is not on the page. New messages: `rumbos:brujula-open`, `rumbos:host-brujula-closed`.
- **The guided tour is remembered per user, in Moodle (host contract v5.14).** New web service
  `format_rumbos_set_map_tour` and user preference `format_rumbos_map_tour` (declared in the privacy provider), sent to
  the app in `host-init` as `preferences.mapTour`; new message `rumbos:tour-done`. `version.php` goes up so Moodle
  registers the function: run the site upgrade after installing.

### Changed

- **The activity popup and the tutor overlay have no bar and no title.** The white strip with the title on the left
  and the **Back to the map** / **Close** button is gone, so the content uses the whole height. The only control is a
  small **Close** (X) button over the top-right corner, with a 44 px touch area, enough contrast on light and dark
  content, a visible focus ring and the accessible name "Close" / "Cerrar" (new string `overlayclose`; `backtomap` and
  `tutorclose` are removed). The dialog is named by the activity title (`aria-label`). What happens when it closes is
  untouched (`host.js`: the SCORM commit, the refresh of the completion state, the messages to the app), as are the
  popup position and the "CSS selectors to hide inside the popup" settings, which never depended on the bar. The
  `data-action` values (`rumbos-popup-close`, `rumbos-tutor-close`) are the same. The map's own **Exit full screen**
  control (contract v5.4, 64 px in the corner) is not part of this and is unchanged.
- **Behaviour change:** the welcome flow's entry quiz now passes only **strictly above** the course's threshold
  (`passedThreshold` is `percent > quizThreshold`, it was `>=`), the product rule and the service's. A student with exactly
  the threshold no longer passes, and with a threshold of 100 nobody passes (the setting takes whole numbers). Nothing
  stored changes; the value is computed when it is read.

### Fixed

- **The Rumbos map no longer shows over an open activity on a phone (host contract v5.13).** Reported: on a phone, after
  a pinch zoom inside a SCORM, the map showed through. Measured: the activity dialog was sized to the visual viewport,
  which halves under a 2x zoom, so it ended half way down the window and the map, still drawn and running, showed
  below it. The dialog is now as tall as the window while the page is zoomed. And the map is taken out of the layout
  (and made inert) while an activity is open, so no change of the viewport can show it; the app is told to stop what it
  runs (`rumbos:host-suspend`) and to start again (`rumbos:host-resume`). Android Back closes the activity, and a watchdog
  makes sure the map cannot stay out with no activity open. See `docs/HOST-CONTRACT.md` ("Focus mode").
- **`rumbos:host-activity-closed` is reliable (host contract v5.12).** It is sent exactly once per open, with the `cmid`
  the activity opened with, on every way out of the overlay, and also for an activity opened from the map (it was only
  sent for a flow step's). The wait for the refreshed state before it is limited to 5 seconds, so a slow or failed read
  no longer holds it back for ever. One record of the open activity (`amd/src/activity_session.js`) serves the opened
  message, the closed message and whatever needs to know that an activity is open.
- The staging tools refused every real site: Moodle turns `true` from config.php into the string `"1"` in `$CFG` while it
  starts, and the check wants the boolean. It now reads the value config.php held, so
  `$CFG->format_rumbos_staging_tools = true;` works and nothing but config.php can allow the tools.

### Added

- A flow step can point at a **custom certificate** (`mod_customcert`): it is listed for the editor and opens in the
  overlay under the same checks as the other modules. A student who may not see it yet gets `forbidden`. Auto-completion
  does not touch it. No message or field of the host contract changed.
- The result receiver verifies **ES256**, the algorithm the Rumbos service signs with. The "Result keys" setting takes
  the service's public key as a JWK or a JWKS, several at once for a rotation; `cli/ec_public_jwk.php` makes the JWK
  from a public PEM. The configured key decides the only algorithm accepted. RSA keys in PEM keep working with RS256.
- The receiver accepts the **statements the Rumbos service sends**: the bare token as the body (`application/jwt`), the
  audience `moodle`, no `exp`, `attempt_id` or `policy`, `jti` as the attempt id, result (schema 1) and attempt (schema
  2) records up to 512 KB. The course and the content are completed only when `passed` **and** `completes_course` are
  true. Before this, no real result could be applied. The development (RS256) form is unchanged. See
  `docs/RESULT-PASSBACK.md`.
- **Staging only:** `cli/reset_test_student.php` resets a test student without deleting evidence (dry run by default). It
  deletes the student's flow progress rows in the course and sets back to incomplete only the completion overrides the
  plugin recorded. It refuses unless config.php sets `$CFG->format_rumbos_staging_tools = true;`. The staging completion
  helper now records each override it makes with the event `staging_completion_overridden`; overrides it made before this
  version have no record, so the reset leaves them alone. See `docs/FINAL-EXAM-GATE.md`.
- Auto-complete (off by default, setting `autocompletecontent`): a verified passing result (check-in or final) marks the
  SCORM packages, files, URLs and pages the student can see as complete, through Moodle's override, with an event per
  activity and an ad-hoc retry task. Only the result receiver can trigger it. The privacy declaration is updated and marked
  for legal review. See `docs/CONTENT-AUTOCOMPLETE.md`.
- `docs/DESIGN-restart-from-zero.md`: an audit of restarting a student after three failed finals. Not implemented.
- Host contract v5.11: a flow step can show a Moodle activity (`resource`, `url`, `page`) in the overlay. Capabilities `activities`
  (editors) and `activity`; messages `request-activities`, `activity-open` and their replies. No address travels in any message.
  A PDF resource shows inline in the overlay whatever its display mode. See `docs/HOST-CONTRACT.md`. New external functions
  `format_rumbos_list_flow_activities` and `format_rumbos_resolve_flow_activity` (run the upgrade).
- Level prerequisites: the message a locked student reads can be replaced in the settings ("Message for a locked level",
  plain text, 500 characters, `{previous}` and `{level}` available). The default now reads "Debes completar el nivel
  anterior (NAME) para acceder a este nivel." and the launch web service answers with the same text. See
  `docs/LEVEL-PREREQUISITES.md`.
- `docs/DESIGN-diagnostic-only-level.md`: an audit, with cost estimates, of a mode that would let a locked student open
  the welcome flow and its check-in. Not implemented.
- Native quiz mirror (off by default; setting "Mirror exams in native quizzes"): in each course, a hidden native quiz
  per published exam and a finished native attempt with the real answers and the service's marks per Rumbos attempt, so
  Moodle's statistics and responses report work. It adds no grade and no completion. It takes the service's exam
  definitions and attempt records at `passback.php`, and answers `unknown_definition` for an attempt whose exam it does
  not have. An admin status page, five tables (run the upgrade), privacy export and erase. See
  `docs/NATIVE-QUIZ-MIRROR.md`.
- Launch assertion: the optional signed claim `uid` (the Moodle user id, an integer), behind the admin setting "Send the
  Moodle user id in launch assertions", **off by default**. Turn it on only after the Rumbos service accepts it. The
  privacy declaration lists it and is marked for legal review. See `docs/FINAL-EXAM-GATE.md`.
- `cli/staging_completion.php`: marks a test student's SCORM activities complete or incomplete, for staging only. It
  refuses unless config.php of the site sets `$CFG->format_rumbos_staging_tools = true`.
- `docs/FINAL-EXAM-GATE.md`: the capabilities the service account needs to read completion, the verification, the override
  path and the deploy order. No schema change, no new capability.

### Fixed

- A result statement whose payload is not JSON now gets `401 bad_signature` instead of a retryable `500`.
- A flaky test of the signature check (it changed a base64 character that can carry no information).

## 0.8.0

### Added

- Level prerequisites (off by default): admin settings `levelgate` and `levelchain` (ordered course ID numbers, validated: each must
  belong to exactly one course, no repeats); capability `format/rumbos:skiplevelcheck` for a recorded per-student exception;
  `cli/level_report.php`, a read-only dry run listing who would be blocked, by level; a "locked" message with a link to the previous level
  (only when the user can open it) and a "could not verify, try again" message with a retry link. See `docs/LEVEL-PREREQUISITES.md`.

### Changed

- The launch assertion and the course page honour the gate when it is on: no assertion and no iframe until the previous level is complete
  in Moodle; a check that cannot run fails closed. Editors and administrators are never blocked. With the switch off, nothing changes.
  Run the upgrade and purge caches after deploying.

## 0.7.1

### Fixed

- Virtual tutor: the host listened for `tutor.open` / `tutor.closed` while the app sends `rumbos:tutor-open` and
  expects `rumbos:host-tutor-closed`, so the button showed and the click did nothing. The host now uses the app's names.
  Messages from the app that the host does not handle are logged once per type. Purge caches after deploying.

## 0.7.0

### Added

- Virtual tutor overlay (contract v5.10): admin setting `tutor_url` (https, the site's own host; empty = off),
  `capabilities.tutor` in `host-init`, and the app messages `rumbos:tutor-open` and `rumbos:host-tutor-closed`. The tutor opens in a
  full-viewport dialog in the Moodle page, with no camera, microphone or location. See `docs/TUTOR.md`; its
  privacy note is for legal review.

## Unreleased (0.6.1)

### Added

- Result passback: `passback.php` receives a JWS (RS256) statement from the Rumbos service, verifies it, applies it once
  (idempotent on `attempt_id`, replay protected on `jti`), keeps the best percent in a grade item and completes the course on a
  pass. Only students can complete; every statement is audited. Answers 200, 400, 401, 409, 422, 429, 503, 5xx.
- Tables `format_rumbos_result` and `format_rumbos_audit`; settings *Accept results*, issuer, tenant and keys.
- `cli/configure_course.php`: sets a course up (dry run unless `--apply`, idempotent, `--revert`).
- Privacy provider declares, exports and erases the new tables (the text needs legal review). Documents: `RESULT-PASSBACK.md`,
  `RESULT-PASSBACK-AUDIT.md`, `DECISIONS.md`.
- `dev/sign-test-statement.php`, a local signer that plays the backend.

### Notes

- Nothing is configured on upgrade. Purge the caches.

## 0.6.0

### Added

- Welcome flow progress per student, stored in Moodle: table `format_rumbos_flow`, the external functions
  `format_rumbos_get_flow_progress`, `format_rumbos_set_flow_step_done` and `format_rumbos_reset_flow_progress`, and
  the host messages of contract v5.8.
- `format_rumbos_get_quiz_result`: the student's own result in a quiz (attempts, finished attempts, an open
  attempt, percentage, pending grading and the outcome against the course threshold), never more than Moodle shows them.
- Contract v5.9: the quiz result says why it is what it is. `previewAttempts`, `canAttempt` and `reason` (`ok`,
  `no_attempts`, `in_progress`, `preview_only`, `cannot_attempt`, `not_graded_yet`) are added to it; the v5.8 fields are
  unchanged and previews are still never counted as attempts. A teacher, manager or administrator who finishes the check-in
  quiz has a preview, not an attempt, and the app can now be told so. See `docs/QUIZ-PREVIEW-ATTEMPTS.md`.
- `cli/quiz_check.php`: a read-only command line check, for the site administrator, of why a user's quiz result is what it is.
- Capability `format/rumbos:resetflow` (editing teacher and manager).
- Course option "Entry quiz result threshold (%)" (0 to 100, default 80).
- Privacy provider with metadata, export and deletion, and observers that delete the progress with its course or user.

### Changed

- The plugin now stores personal data in Moodle; see the README and SECURITY.md.

### Not included

- Progress is not part of course backup and restore.

### Upgrading

1. Copy the new version and run the Moodle upgrade (`php admin/cli/upgrade.php` or the notifications page). It creates
   the table, registers the capability, the functions, the cache and the event observers.
2. Purge the caches (Site administration > Development > Purge caches) so the new strings, the JavaScript and the
   course option appear.
3. Existing courses read the threshold as 80 until it is edited in the course settings.
4. Review your privacy notice: the plugin now keeps the progress of each user in the site's database.
