# Rumbos course format for Moodle

`format_rumbos` is a Moodle course format that presents a course as an interactive
map. It is a thin client for the external Rumbos service: the plugin shows the
service's app inside the course page, tells it who is asking and what that user can
see in Moodle, and keeps the standard course content available as a fallback. It
holds no map data and no game logic.

| | |
| --- | --- |
| Component | `format_rumbos` |
| Release | 0.3.1 (alpha) |
| Moodle | 5.2 to 5.3 |
| PHP | 8.3 or later |
| Licence | GPL-3.0-or-later |

## How it works

The course page contains the Rumbos app in an iframe, above the standard course
content. A small JavaScript module on the page relays messages between the iframe and
Moodle:

1. When the app announces that it is ready, the page asks Moodle for the current
   user's course state (which activities they can see, what is restricted, what is
   complete) and for a launch assertion, and sends both to the app.
2. The launch assertion is a short-lived JWS signed with a key that belongs to the
   Moodle site. It tells the Rumbos service who is asking and with which role. The
   service verifies it with the site's public key.
3. When the app asks to open an activity, the page opens it in a popup over the map
   (see [Activity popups](#activity-popups)), or in a new tab for the modules listed in
   the settings. The page only follows URLs found in its own copy of the course state,
   never a URL supplied by the app.
4. While the popup is open the page reads the course state again after every page the
   activity loads, so progress is current when the user comes back (see
   [Progress and completion](#progress-and-completion)).
5. The map editor appears only for users who hold `format/rumbos:editmap` **and** have
   Moodle's editing mode on ("Turn editing on"). With editing off a teacher sees the
   map as students do, with a note to turn editing on.

If the app does not answer within 8 seconds, or reports an error, the iframe is
removed and the standard course content is shown, so users never lose access to their
activities. Teachers also see a notice that explains what happened.

The course state is always computed for the user who is logged in. Nothing in the
plugin accepts a user id.

### Progress and completion

The course state tells the app, for each activity, whether it is `none` (no completion
condition), `incomplete`, `complete` or `failed`, and whether the course tracks completion
at all (`courseCompletionEnabled`). The page never serves it from Moodle's completion cache,
which a web server can keep for up to an hour after another one changed the data.

- **An activity with no completion condition never completes on the map.** In the activity's
  settings, under "Completion conditions", choose "Add requirements" (for example view, receive
  a grade, receive a passing grade). Editors get a one-click shortcut from the map editor: the
  app asks the page to open the activity's settings, and the page opens them in a new tab, with
  only the completion section expanded.
- **A quiz that requires a passing grade is `failed` until an attempt passes.** That is Moodle's
  own state, not the plugin's.
- **Refresh.** While the popup is open the state is read again after every page the activity
  loads (at most once every two seconds, never two requests at once) and when the popup closes.
  A quiz submission ends on a review page, so it is caught. Nothing is read on a timer while the
  popup is closed. Completion that changes without the page navigating (a SCORM or H5P package
  reporting inside its frame, a teacher grading later) shows at the next read: closing the
  popup, or the app's own refresh, except for the modules in the **Modules the popup keeps
  checking** setting (default `scorm,h5pactivity`), whose open popup also reads the state every
  15 seconds while the tab is visible. What a read costs, and the completion state of every
  quiz condition as measured, are in [docs/COMPLETION-STATES.md](docs/COMPLETION-STATES.md). The full policy is in [docs/HOST-CONTRACT.md](docs/HOST-CONTRACT.md).

### Full screen

The app can ask for full screen. It is a CSS overlay over the whole viewport, plus the
browser's own full screen where it exists (a refusal changes nothing). **While it is on, an
**Exit full screen** button floats over the top-right corner of the app, which takes the whole window. It works
from the keyboard, and works even if the app is frozen. The app hides its own fullscreen toggle
until the mode ends.
Escape also exits when the focus is on the Moodle page. The app must keep that corner free of
controls and hide its own fullscreen toggle until the mode ends. Activity popups open inside the
browser's full screen when it is on, so opening and closing an activity does not end it. The page tells the app
(`host-fullscreen`) every time the mode changes, for whatever reason, and restores the focus
and the scroll position on exit. The whole contract is in [docs/HOST-CONTRACT.md](docs/HOST-CONTRACT.md).

### Launch assertion

Signed with RS256. The header carries the key id (`kid`). The claims are:

| Claim | Value |
| --- | --- |
| `iss` | Moodle `wwwroot` without a trailing slash |
| `aud` | The configured audience (default `rumbos`) |
| `sub` | Pseudonymous user id: HMAC-SHA256 of the Moodle user id with a per-site secret, as 32 hexadecimal characters |
| `course` | Moodle course id |
| `role` | `editor` if the user has `format/rumbos:editmap` in the course, otherwise `student` |
| `iat`, `exp` | Issue time and expiry, 60 seconds apart |
| `jti` | 128-bit random identifier, new for every assertion |
| `uid` | **Optional, off by default.** The Moodle user id, as an integer. Present only when the administrator turns on "Send the Moodle user id in launch assertions", after the Rumbos service accepts it. See [docs/FINAL-EXAM-GATE.md](docs/FINAL-EXAM-GATE.md) |

The assertion contains no name, email address or other personal data. With `uid` on, it does carry the Moodle user id, which
links the pseudonym `sub` to a Moodle account (privacy declaration pending legal review).

## Level prerequisites

Optional and **off by default**. Students may be enrolled in any level but see the Rumbos content of a level only after completing the
previous level in Moodle. Set the ordered course ID numbers (`levelchain`, for example `1000,1001,<B1>,1002`) and the switch
(`levelgate`) under Site administration > Plugins > Course formats > Rumbos. Review who would be blocked first, without enabling anything:

```
php public/course/format/rumbos/cli/level_report.php
```

Editors and administrators are never blocked. For one student with a legitimate exception, assign a role holding the capability
`format/rumbos:skiplevelcheck` in that course. Audit, limits, rollout and how to turn it off: [docs/LEVEL-PREREQUISITES.md](docs/LEVEL-PREREQUISITES.md).

## Requirements

- Moodle 5.2 or 5.3. Since Moodle 5.1 plugins live under the `public/` directory; the
  instructions below use that layout.
- PHP 8.3 or later with the OpenSSL and Sodium extensions (both are required by Moodle
  itself).
- A Rumbos service reachable over HTTPS from the users' browsers, on a different origin
  than Moodle.

## Installation

### From a ZIP file

Every release (a Git tag such as `v0.2.0`) has its ZIP attached to the GitHub release
and to the workflow run that built it; see [docs/RELEASE.md](docs/RELEASE.md). To build
one yourself, from a checkout of this repository:

```sh
scripts/build-zip.sh
```

This writes `dist/format_rumbos-<release>.zip`. The archive has a single top-level
folder named `rumbos` and contains only the files that belong to the plugin.

Then, as an administrator, open **Site administration > Plugins > Install plugins**,
upload the ZIP, and follow the prompts to complete the upgrade. **Run the upgrade and purge
the caches** (Site administration > Development > Purge caches, or `php admin/cli/purge_caches.php`):
release 0.3.0 and later add site settings and course options, and the new layout is in `styles.css`, which Moodle
serves from its cache. Every release that adds a web
service function needs that upgrade too. The steps, and what older
builds of the Rumbos app should expect (they never send `rumbos:no-content` or
`rumbos:preferred-size`, so they keep working: no fallback for an empty map, and automatic mode keeps the
reserved 16 / 9 box), are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Manually

1. Place the plugin so that `version.php` is at `public/course/format/rumbos/version.php`
   under the Moodle directory. The folder must be named `rumbos`.
2. Complete the installation from **Site administration > Notifications**, or run:

   ```sh
   php admin/cli/upgrade.php
   ```

Installation generates the site's signing key pair and the secret used for
pseudonymous ids. Both are stored encrypted with Moodle's encryption key.

### Spanish strings

The plugin includes English and Spanish strings. The Spanish ones are used when the
`es` language pack is installed on the site.

## Configuration

Open **Site administration > Plugins > Course formats > Rumbos**.

| Setting | Description |
| --- | --- |
| Enable Rumbos | Master switch, off by default. When off, Rumbos courses show only the standard Moodle content. |
| Rumbos app URL | HTTPS address of the Rumbos app, for example `https://rumbos.example.com`. The value is stored as an origin plus an optional path with no trailing slash. Anything that is not HTTPS is rejected, as are credentials, query strings and fragments. The URL must not be on the same origin as Moodle. |
| Audience | Value of the `aud` claim. It must match the value configured in the Rumbos service. Default `rumbos`. |
| Modules that open in a new tab | Comma-separated module names (default `bigbluebuttonbn,lti`) whose activities open in a new tab instead of the popup, because video conferences and external tools usually refuse to run inside a frame. Leave it empty to open everything in the popup. |
| Height of the Rumbos area | Default for every course: `auto` (the app's proportions decide, within the limits), a percentage of the screen height, or a fixed height in pixels. See [Size of the area](#size-of-the-area). |
| Height | The percentage (40 to 100) or the pixels (360 to 1600) of the mode above; 0 for the built-in value (75 percent, 700 pixels). |
| Height on small screens | Percentage of the screen height (50 to 100, default 80) on screens narrower than 768 px. |
| Minimum and maximum height | Pixels (200 to 1000, default 360; 400 to 4000, default 1600). No course can go outside them on a computer screen. |
| Minimum students to show statistics | Default 5, at least 1. The teacher's completion counts are given only when at least this many students are tracked in the course or group being looked at. See [Completion statistics](#completion-statistics-for-teachers). |
| Accept results, Result issuer, Result tenant, Result keys | The receiver of signed results from the Rumbos service. Off by default. See [Result passback](#result-passback-and-course-completion). |
| Mirror exams in native quizzes | Keeps each published exam as a hidden native quiz, with each attempt and its real answers, for Moodle's quiz reports. Off by default. See [Native quiz mirror](#native-quiz-mirror). |
| Registration | Read-only panel with what the Rumbos service needs to know about this site: issuer, host origin, audience, key id, public key and its fingerprint, a registration command, and a diagnostic. See [Registering the site](#registering-the-site-in-the-rumbos-service). |

To use the format, a teacher selects **Rumbos** as the course format in the course
settings.

The capability `format/rumbos:editmap` decides who is an editor in the app. By default
it is granted to the editing teacher and manager roles.

### Completion statistics for teachers

In editor mode the app can show how many students completed each activity (a heat map). The
numbers are computed in Moodle as **aggregates**, handed to the iframe through the page and
never sent to the Rumbos service; they contain no user id, name or per-user row, and the plugin
stores nothing of its own: no table, no log entry. See the contract in
[docs/HOST-CONTRACT.md](docs/HOST-CONTRACT.md#completion-statistics-v57).

- **Capability `format/rumbos:viewstats`**, in the course: editing teacher and manager by default.
  Grant it to another role (for example the non-editing teacher) in the course or site
  permissions. It is checked on the server for every request.
- **Who is counted:** the students Moodle's own completion reports track: actively enrolled
  (suspended enrolments, disabled enrolment methods and users outside their dates are left out),
  holding `moodle/course:isincompletionreports`, and not deleted. Teachers are not counted.
- **Groups.** In a course that uses groups, a user without `moodle/site:accessallgroups` sees only
  the groups they belong to, and "all" means those groups together; one who belongs to none sees
  nothing. In a course without group mode every group can be chosen, as in the core reports.
- **Minimum cohort.** Below the setting **Minimum students to show statistics** (default 5) no
  count at all is given, so a number can never point at one or two people.
- **Cache.** Results are cached per course and group (Moodle cache `coursestats`, an application
  cache) for **5 minutes**, so a heat map costs one aggregate query per 5 minutes however many
  teachers look. The numbers can be up to that old. Changing the minimum is effective at once;
  changing an activity's completion rules can take up to 5 minutes to show. The cache can be
  purged at **Site administration > Development > Purge caches** (the *Completion counts per
  course and group* entry).
- **Forcing a refresh.** The AJAX function `format_rumbos_get_course_stats` has a `refresh`
  parameter that recomputes instead of using the cache, for holders of the capability, and at
  most once every 30 seconds per course and group. The page does not send it yet: the contract
  has no field for it, so a teacher waits out the 5 minutes or an administrator purges the cache.

### Welcome flow progress and entry quiz

The app can run a mandatory welcome flow (video, HTML, PDF, a Moodle quiz). The flow itself lives in the Rumbos
service; **who completed which step lives in Moodle**, and nothing about a student's progress or quiz result is sent to
the service. The contract is in [docs/HOST-CONTRACT.md](docs/HOST-CONTRACT.md#welcome-flow-progress-and-quiz-results-v58)
(v5.8) and [why a quiz result is what it is](docs/HOST-CONTRACT.md#why-a-quiz-result-is-what-it-is-v59) (v5.9).

| What | Where |
| --- | --- |
| Table `format_rumbos_flow` | One row per user, course, map and step: course id, user id, map id, step key, revision, method (`completed`, `fallback`, `unavailable`) and the time. At most 500 rows per user and course; repeating a step keeps the earliest completion of the same revision and a higher revision replaces it. |
| Capability `format/rumbos:resetflow` | In the course: editing teacher and manager by default. Needed to reset **another** user's progress; resetting your own needs `format/rumbos:editmap`. |
| Course option "Entry quiz result threshold (%)" | In the course settings, 0 to 100, default 80. 0 means no branching on the result. Only someone who may update the course can change it. |
| External functions | `format_rumbos_get_flow_progress`, `_set_flow_step_done`, `_reset_flow_progress`, `_get_quiz_result`. AJAX only, always about the current user; writes are limited to 30 a minute per user. |
| Quiz result fields of v5.9 | `previewAttempts`, `canAttempt` and `reason` (`ok`, `no_attempts`, `in_progress`, `preview_only`, `cannot_attempt`, `not_graded_yet`), added to the v5.8 fields, which are unchanged. Derived when read; nothing is stored. |
| `cli/staging_completion.php` | **Staging only.** Marks a test student's SCORM activities complete or incomplete to try the final-exam gate; refuses unless config.php of the site sets `$CFG->format_rumbos_staging_tools = true;`. See [docs/FINAL-EXAM-GATE.md](docs/FINAL-EXAM-GATE.md). |
| `cli/reset_test_student.php` | **Staging only.** Deletes a test student's flow progress rows and takes back the completion overrides the plugin recorded; deletes no SCORM track, attempt or grade. Dry run unless `--apply`; same refusal as above. See [docs/FINAL-EXAM-GATE.md](docs/FINAL-EXAM-GATE.md). |
| `cli/quiz_check.php` | Read-only command line check, for the site administrator, of why a user's quiz result is what it is. See below. |

Progress is not stored for a guest, for somebody who used "Log in as" and for a user who takes no part in the course
(the app is told `persistent: false`). It is the client's own record of its progress, a convenience and not a security
boundary: nothing in Moodle decides anything on it.

**What the quiz result honours.** The result goes to the student's own browser and is never more than Moodle would show
them. The percentage is `null` unless ALL of these hold: the course shows grades to students; the user may view grades;
the gradebook item, the grade and any "hidden until" date leave the grade visible; the quiz's **review options** show the
marks for every finished attempt (the test the quiz page makes before it prints the final grade, so "marks: not shown
after the attempt" gives `null`); the quiz is graded; and there is a finished attempt. The value is the gradebook grade,
so the **grading method** (highest, average, first, last) and teacher overrides apply. Only the finished state is a
finished attempt (abandoned attempts and previews are ignored). **Not honoured:** the other review options (feedback,
correct answers), the "show total only if hidden items" category rules, and group or availability rules beyond what
makes the activity visible to the user. The threshold outcome is `null` as well whenever the percentage is, or grading
is pending, so it cannot give a hidden grade away.

**Teachers, managers and administrators do not make attempts, they make previews.** Moodle flags an attempt as a *preview* when
the user holds `mod/quiz:preview` (teacher, non-editing teacher, manager, site administrator, or any user who holds one of
those roles next to the student one). A preview is not an attempt: it never reaches the gradebook, the quiz's own counts and
reports leave it out, and so does the quiz result, which keeps them apart in `previewAttempts`. Somebody who finishes the
entry quiz with such an account sees the step stay locked. `reason` says so (`cannot_attempt`, or `preview_only` for an
administrator) and the app can tell them to use a student account, or Moodle's **Switch role to... Student** in the course
before opening the quiz. An attempt left with "Finish attempt ..." but without "Submit all and finish" stays open
(`reason: in_progress`). The evidence, with the core code and a table by account type, is in
[docs/QUIZ-PREVIEW-ATTEMPTS.md](docs/QUIZ-PREVIEW-ATTEMPTS.md).

**Reading the check in production.** Copy this version, then run **as the web server user, from the Moodle directory**:

```
php public/course/format/rumbos/cli/quiz_check.php --cmid=310 --username=<the evaluator's username>
```

(`--email=` or `--userid=` also work; `--json` prints JSON; Moodle before 5.1 has no `public/`, so drop it from the path.)
It prints whether the user is enrolled and may view the quiz, `mod/quiz:attempt` and `mod/quiz:preview`, the attempts by
state (finished, in progress, overdue, submitted, abandoned and **preview**), whether the grade is hidden and why a
percentage is withheld, the reason, and the exact result the app receives. A line "mod/quiz:preview: yes" and a **preview**
count above 0 confirm it. It changes, stores and logs nothing. Without installing it, the same is in the database (read
only): `SELECT u.username, a.state, a.preview, a.timefinish FROM mdl_quiz_attempts a JOIN mdl_user u ON u.id = a.userid
JOIN mdl_course_modules cm ON cm.instance = a.quiz AND cm.id = 310 ORDER BY a.timemodified DESC;` (`preview = 1` rows are
previews; only the latest is kept per user, because a new attempt deletes the earlier previews). It sees the user's **own**
roles: a role switched in a browser session is not visible from outside that session.

**For the result to appear.** The entry quiz must show its grade to the student: the gradebook item and the grade are not
hidden, and the quiz's review options show the marks after the attempt (and while it is open, if you want the result at
once). Otherwise the app gets `percent: null` and `passedThreshold: null` and shows the neutral result.

**Resetting your own progress.** A user needs Moodle's **editing mode on** to reset their own progress, because the host only
enters editor mode with it (the `flow-reset` message is answered `readonly` otherwise), and the capability
`format/rumbos:editmap`.

**In the activity overlay.** Use browser security **None** for the entry quiz. A quiz with a password (the form appears in
the overlay), a time limit and the normal attempt, finish and review pages work inside the overlay. A quiz with the
**"Full screen popup with some JavaScript security"** setting (`securewindow`) also completes in the overlay, but in a
different way: Moodle opens the attempt in a **separate browser window**, and the overlay frame stays on the quiz page
and reloads when the student finishes. That needs the browser to allow the popup and the overlay to stay open until the
student finishes; see [SECURE-WINDOW-QUIZZES.md](docs/SECURE-WINDOW-QUIZZES.md) for the verified cause and the limits.
A time limit keeps running while the overlay is closed, and an attempt that has run out of time stays
"in progress" until Moodle's cron or the next view of the quiz submits it. Closing the overlay does not push the result; the app asks again.

**Backup and restore.** The progress is **not** included in course backups in this phase: a restored or duplicated course
starts with no progress. The threshold option is, as part of the course settings.

### Result passback and course completion

The Rumbos app has a native check-in and final exam. **The browser never reports a grade.** The Rumbos service sends this
site a **signed result statement** (a JWS, ES256) and the plugin verifies it, records the
result and, on a pass, completes the course in Moodle's own completion system, so Moodle's reports and the certificate keep
working. The contract the backend follows is [docs/RESULT-PASSBACK.md](docs/RESULT-PASSBACK.md); the audit that led to it,
with the mechanisms considered and why they were rejected, is [docs/RESULT-PASSBACK-AUDIT.md](docs/RESULT-PASSBACK-AUDIT.md).

1. **Turn the receiver on**: in the Rumbos settings tick *Accept results*, set the *Result issuer* and *Result tenant* the
   Rumbos service uses, and paste its public key(s) as a JWK or JWKS in *Result keys* (`cli/ec_public_jwk.php` makes
   one from a PEM). The page shows the address to give the service
   (`https://<moodle>/course/format/rumbos/passback.php`). Until a course is set up (step 2) the receiver answers `503`
   and the service keeps its results. The service sends a published exam's results only after its **definition** is
   accepted, which the [native quiz mirror](#native-quiz-mirror) does: turn it on when the service's tenant has a
   mirror endpoint. The steps for production, with how to verify them, are
   in [the same document](docs/RESULT-PASSBACK.md#production-configure-the-key-and-verify-with-a-real-statement).
2. **Set a course up** with the administrator's command. It is a **dry run unless `--apply` is given**, and nothing is
   configured on install or upgrade:

   ```sh
   php public/course/format/rumbos/cli/configure_course.php --course=10            # prints the state and what would change
   php public/course/format/rumbos/cli/configure_course.php --course=10 --aggregation-any --apply
   php public/course/format/rumbos/cli/configure_course.php --course=10            # again: "Nothing to change"
   ```

   `--pass-percent` (default 80) and `--pass-operator` (`gt`, default, or `gte`) only set the gradebook's "grade to pass" as a
   **display mirror**: Moodle compares with "greater or equal", so it cannot decide a "strictly more than" rule, and the
   service's `passed` is what counts. `--aggregation-any` is needed for "check-in **or** final" when the course also has
   other completion criteria (for example the fallback quiz); it is never changed without being asked.
3. **What the command leaves**: course completion on; the grade item **Rumbos result** (idnumber `rumbos_result`, 0 to
   100) holding the **best** percent of the check-in and the final, which a later worse attempt never lowers; the role
   **Rumbos result** (`rumbosresult`), assigned to nobody, whose only permission is to mark; and the completion criterion
   **Manual completion by Rumbos result**, which the receiver marks on a pass. A student cannot mark it.
4. **To undo**: `--course=10 --revert --apply` removes the criterion and the grade item when it holds no grades;
   `--drop-grades` removes it with its grades. The role, the overall aggregation and every completion that already
   happened stay: they are real.

Only a student can complete the course: a teacher, a manager, a site administrator and anybody who may edit the map are
refused with `422 role_not_allowed`, even when also enrolled as a student, and a role switched to Student in a browser is
invisible to the receiver. Every statement, accepted or refused, writes a row to `format_rumbos_audit` (time, status,
reason, the pseudonymous reference, the score; no name, email or address), and the receiver applies each attempt once
(the service's `jti`). Neither table is purged by the plugin; the retention is a decision for the site owner and
legal advice.

### Native quiz mirror

Off by default. For Moodle's own statistics and responses report, the plugin keeps each published Rumbos exam as a
**hidden quiz** in the course and writes each attempt into it as a finished native attempt with the real answers. It adds
no grade column and grants nothing: grades and completion come only from the result. Students cannot open it, and the
correct answers are readable by whoever can read the course's question bank. How it works, how to enable it and how to
verify an attempt: [docs/NATIVE-QUIZ-MIRROR.md](docs/NATIVE-QUIZ-MIRROR.md).

### Size of the area

Every Rumbos course can choose its own mode and height in **Course settings**
(**Height of the Rumbos area**, **Height**, **Height on small screens**), or leave them on
the site default. The precedence is the course, then the site default, then the built-in
values. The options are ordinary course format options, so they appear in the normal course
form and are **backed up and restored with the course** (a duplicate keeps them).

- **Automatic** (the built-in mode): the app reports the proportions of the displayed level
  (`rumbos:preferred-size`) and the height follows them for the width available, within the
  site minimum and maximum. Before the app answers, a 16 / 9 box is reserved, so the page
  does not jump.
- **Percentage of the screen height** and **fixed height** give every level the same height.
- On small screens the area takes the "height on small screens" percentage in every mode,
  leaving a strip of the normal page below it to scroll with.
- **Full screen** is always exactly the screen, whatever the settings say.

A value outside the range of its mode is refused by the course form and, if it was written
some other way, ignored when read (the next level of the precedence applies).

**Width.** In the Boost theme Moodle limits every course page to a column of 830 px: the
core page adds the body class `limitedwidth`, which Boost turns into a maximum width of the
main area. On Rumbos courses the plugin removes only that limit, so the map has the width
the drawers leave (checked on Moodle 5.2.4 with Boost). It names Boost's own selector, so on
another theme it does nothing and the theme's width applies. What still depends on the
theme: a theme or a custom SCSS that sets its own width for the course page, and the page
header and the navigation tabs, which Boost keeps at 830 px.

### Activity popups

Activities open in a dialog over the map that has no bar and no title: the activity fills the
window, with a small **Close** (X) button over its top-right corner. Inside it the activity runs in Moodle's core as usual:
assignments, quizzes, SCORM, H5P, lessons, forums, pages, files and URLs can be opened,
used and submitted. When the user leaves (the button, the Escape key, or an activity's
"Continue" / "Exit activity" that goes to the course page) the popup closes, the course
state is refreshed and the app gets the new progress.

- There is no header: the dialog's name for assistive technology is the activity title. Moodle's SCORM player
  prints its own **Exit activity** button in a row of its own; inside the popup that row is hidden,
  because it only repeated the way back. A button that belongs to a SCORM package itself (for
  example **TERMINAR CURSO** in a Rise or Storyline course) is the package's and is left alone.
- **Close** and Escape save a SCORM package's progress before closing: the host
  tells the player's API adapter to commit what the package has set, waits for the answer (at most
  4 seconds) and closes. If the commit is refused or times out the popup still closes and the
  reason is logged to the browser console. Other modules close at once. See
  [docs/DESIGN-popup-full-bleed.md](docs/DESIGN-popup-full-bleed.md#leaving-a-scorm-activity).
- The popup fills the window (or the window below the site header) and the activity fills
  the popup. Inside the popup frame only, the activity page uses the theme's `embedded`
  layout and hides the CSS selectors you list. See [The popup without site chrome](#the-popup-without-site-chrome).
- Links in an activity that lead to another website open in a new tab.
- On small screens the popup fills the screen. It follows the visible viewport, so the
  on-screen keyboard does not cover it.
- Moodle sends the `Sec-Fetch-Dest` and `Sec-Fetch-Site` headers that the page hook
  uses to recognise the popup. If a proxy strips them the activity still works, but with
  the activity's own layout (header and drawers) inside the popup; the selectors you list
  are still hidden.

The results of testing every activity type are in [docs/MANUAL-TESTS.md](docs/MANUAL-TESTS.md)
and the reasoning behind the design in
[docs/DESIGN-activity-popups.md](docs/DESIGN-activity-popups.md).

### The popup without site chrome

A theme can print a header, a footer or a widget on every page, including the activity page inside
the popup (with Boost Union this is usually its Additional HTML). Moodle's `embedded` layout does not
remove those, so the plugin lets you name them. Four settings control this:

| Setting | Description |
| --- | --- |
| Popup mode | `Automatic` (default): the activity page gets the `embedded` layout and the selectors below are hidden. `Only hide the selectors`: the activity keeps its own layout. `Off`: activity pages are not touched. |
| CSS selectors to hide inside the popup | One selector per line (at most 30). For example the ids or classes of the government bar, the site header, the accessibility widget and the footer. Simple selectors only (no braces, `@`, `url()`, commas or comments). |
| Popup position | `Full screen` (default) or `Below the site header`, which leaves the site's header visible above the popup. |
| Site header selector for the popup | The header the popup sits below; used only with that position. |

Everything applies only to a page framed by the popup, in the session of the user who opened
it, while the popup is open (see [SECURITY.md](SECURITY.md)). Every other page, and the same
activity opened in another tab, is served as before. How to find the selectors, the layout
reasoning and the SCORM settings are in
[docs/DESIGN-popup-full-bleed.md](docs/DESIGN-popup-full-bleed.md).

**Deploying.** Upgrade the plugin (the new external functions are registered by the upgrade),
purge all caches (the JavaScript and the stylesheet are cached), fill in the settings above,
and run the checks in [docs/MANUAL-TESTS.md](docs/MANUAL-TESTS.md).

### Rotating the key

**Rotate key** (in the registration panel) generates a new key pair after a confirmation.
The pseudonymous ids do not change. The previous public key stops working immediately,
so add the new one in the Rumbos service straight away; launches fail until you do.
The site is already registered, so the first-time `add` command would be refused: use the
service's `add-key` command with the new key file, the issuer and the new key id, all
shown in the panel (`python -m app.scripts.tenants add-key --issuer ISSUER --kid KID
--public-key-file moodle.pub.pem`; check the flags with `--help`).

## Registering the site in the Rumbos service

The Rumbos service must know the site before it accepts its assertions, and it compares
what it knows with each assertion character by character. One wrong character makes
every launch fail with the same generic error, so the plugin shows everything in one
panel, read from the code that signs the assertions rather than worked out by hand.

1. Open **Site administration > Plugins > Course formats > Rumbos** and find the
   **Registration in the Rumbos service** panel. It shows:

   | Value | Meaning |
   | --- | --- |
   | Issuer (`iss`) | Moodle's `wwwroot` in the form the plugin signs: lower-case host, no default port, no trailing slash. It can differ from the address in your browser, for example behind a proxy. |
   | Host origin | The origin of this site, which the service allows to embed the app. |
   | Audience (`aud`) | The service must be configured with the same one. |
   | Key id (`kid`) | Identifies the key in the assertion header. |
   | Fingerprint | SHA-256 of the public key, to compare with what the service reports. |
   | Public key | The PEM block, with a copy button. |

2. Copy the **registration command**, replace `<site name>` with a name for the site, and
   run it where the Rumbos backend is installed. It writes the public key to
   `moodle.pub.pem` and calls the backend's tenants command:

   ```sh
   python -m app.scripts.tenants add --name "<site name>" \
     --issuer https://moodle.example.com \
     --host-origin https://moodle.example.com \
     --kid 0123456789abcdef \
     --public-key-file moodle.pub.pem
   ```

   The command comes from the backend, not from the plugin: check its flags with
   `python -m app.scripts.tenants add --help`, because they can change until that
   command line is final.

3. Always pass `--kid`, as the panel does. Without it the backend derives a key id from
   the DER encoding of the key, which is **not** the id the plugin puts in the assertion
   header, and every launch fails because the key is unknown.

4. Make sure the backend runs with the same audience as the panel shows.

5. Compare the fingerprint, then check the registration with
   `python -m app.scripts.tenants list`.

If launches still fail, **View sample assertion (unsigned)** in the panel shows the
decoded header and claims of a fresh assertion for you, so you can compare the `iss`,
`aud` and `kid` with what you registered. It never shows the token or its signature.
The backend's `python -m app.scripts.tenants diagnose` command reads a real assertion on
standard input and says which check it fails; an assertion expires after 60 seconds.

## Network and Content Security Policy

The browser loads the app directly, so two things must allow it.

**Moodle's side.** If the Moodle site, its reverse proxy or a web application firewall
sends a `Content-Security-Policy` header that restricts frames, add the origin of the
app to `frame-src` (or to `child-src` or `default-src` if `frame-src` is not set). For
example:

```
Content-Security-Policy: frame-src 'self' https://rumbos.example.com
```

Merge this with the directives you already have.

**The app's side.** The response for the app's `/embed` page must allow Moodle to frame
it, using the origin of the Moodle site:

```
Content-Security-Policy: frame-ancestors https://moodle.example.com
```

and it must not send `X-Frame-Options: DENY` or `SAMEORIGIN`. If you operate the Rumbos
backend, `python -m app.scripts.tenants frame-ancestors` prints the header value for
every registered site.

The iframe is sandboxed with `allow-scripts allow-same-origin allow-forms allow-downloads`, sends no
referrer, and delegates two browser features to the app with `allow="fullscreen; autoplay"`
(plus the legacy `allowfullscreen`), so that the video player the app nests can go full
screen and play. See "The video's full screen button does nothing" below. The app needs the forms
because its editor is built on them, and the downloads for the map Export button, which saves a
file the app generates itself. It cannot navigate
the Moodle page, open pop-ups or show modal dialogs. The page takes care
of opening activities.

## Troubleshooting

**The course shows the standard content instead of the map.** Moodle gives up on the
app after 8 seconds or when the app reports an error. Teachers see a notice with the
reason. The reason is also available on the page, as `data-state` and `data-reason` on
the element `[data-region="rumbos-container"]`:

| `data-state` | Meaning |
| --- | --- |
| `waiting` | The page is waiting for the app to announce itself |
| `ready` | The app is running |
| `degraded` | The page fell back. `data-reason` is `timeout`, `error` (a Moodle call failed), or the error code the app reported |

**A blank or refused iframe.** Open the browser's developer tools. A message about
`frame-ancestors`, `X-Frame-Options` or `frame-src` means one of the two policies
above. Also check that the app URL is reachable from the user's browser and that its
certificate is valid.

**The video's full screen button does nothing, or the video will not start by itself.**
The welcome video sits in a second iframe inside the app, so the browser grants
`fullscreen` and `autoplay` only if every iframe in the chain delegates them and no
`Permissions-Policy` header forbids them. This plugin sets the first link
(`allow="fullscreen; autoplay"` on the Rumbos iframe); the app must set the second on its
video iframe. Check, in this order:

1. The Rumbos iframe: in the developer tools, the element `[data-region="rumbos-frame"]`
   must have `allow="fullscreen; autoplay"`. If it does not, an old copy of the plugin
   or a cached template is in use: upgrade, then purge the caches.
2. The video iframe inside the app has its own `allow` that includes `fullscreen`
   (and `autoplay`).
3. No `Permissions-Policy` (or the older `Feature-Policy`) response header removes the
   feature. It must be absent on the Moodle page and on the app's `/embed` page, and
   on the video provider's page. Neither Moodle nor this plugin sends one, but a reverse
   proxy, CDN or security module often adds a default such as
   `Permissions-Policy: fullscreen=()` or `autoplay=()`. Allow the feature there:
   `fullscreen=(self "https://rumbos.example.com")`, or remove the header.
4. In the console of the video frame (choose the frame in the console's context
   selector), `document.permissionsPolicy.allowsFeature('fullscreen')` and
   `allowsFeature('autoplay')` must both return `true`. `false` means a link in the
   chain or a header is blocking it.

Chrome reports a blocked request in the console as
`Permissions policy violation: fullscreen is not allowed in this document.`

**Launches are rejected after rotating the key.** The Rumbos service still has the old
public key. Add the current one as described under [Rotating the key](#rotating-the-key).

**Launches fail with `launch_failed` right after registering the site.** Use **View
sample assertion (unsigned)** and compare its `iss`, `aud` and `kid` with the
registration. The usual causes are a site registered without `--kid`, an issuer that
differs by one character (`http` instead of `https`, `www`, a trailing slash, a
sub-path), a different audience, and clocks on the two servers that differ by more than a
few seconds, since an assertion lasts 60 seconds.

**The settings page reports that the keys cannot be decrypted.** Moodle's encryption
key file, in `dataroot/secret`, was lost or replaced, for example by restoring a
database without it. The stored private key and the secret for pseudonymous ids can no
longer be read. Use **Reset keys**. This replaces the key pair and the secret, so every
user gets a new pseudonymous id and the Rumbos service sees them as new users. Back up
`dataroot/secret` together with the database to avoid this.

A second cause needs no reset: ownership. The key file is created readable only by the
user that first needed it, so installing or upgrading the plugin from the command line as
another user than the web server's (for example `root`) leaves a key the web server
cannot read. Fix the ownership of `dataroot/secret` so the web server user owns it, and
run such commands as that user from then on, for example
`sudo -u www-data php admin/cli/upgrade.php`.

**An error about the app URL.** It must be HTTPS and on a different origin than Moodle.

## Privacy

With the [native quiz mirror](#native-quiz-mirror) on, Moodle also stores the exams **with their correct answers** and each
student's answers in native quiz attempts, plus a table that names the user and the service's attempt
(`format_rumbos_mirror_attempt`). See [docs/NATIVE-QUIZ-MIRROR.md](docs/NATIVE-QUIZ-MIRROR.md#security-and-privacy).

**The declaration below is a draft that needs legal review before it is presented as final.** Moodle stores three kinds
of personal data for the plugin: which step of a welcome flow a user completed in a course, when, how, and which map
(table `format_rumbos_flow`); the results of check-in and final exams that the Rumbos service reported (table
`format_rumbos_result`, plus the grade and the course completion they cause, which Moodle's own privacy providers cover); and
the audit of every result statement received (table `format_rumbos_audit`: the pseudonymous reference and the score, never a
name, an email or a network address). The results and the audit are **not purged automatically** because they back a
certificate; the retention period is open. The privacy provider exports them, deletes the results and makes the audit rows
anonymous on an erasure request, and they go with their course or user. The Rumbos service also keeps what the user does in
the app (practice attempts for 90 days, assessment records without an automatic deletion, saved words and progress until
deleted); **there is no channel from the plugin to forward an erasure request to it**, so such a request goes to the
service's operator. The flow progress is **personal data processed inside Moodle**, so in
Colombia the site owner is its controller under Ley 1581 de 2012 and its regulations: it needs the data subject's
authorisation and a purpose (tracking the welcome flow), and must honour the rights of access, correction and deletion.
The privacy provider exports and deletes it (per course, per user, and for a list of users), and it is deleted with
its course or its user. It is not part of course backups. When a user opens a Rumbos course page,
the Rumbos service receives the pseudonymous id, the course id and the role, and the
user's browser connects to it directly, so it also sees the network address and
browser details of that request. Both are declared through Moodle's privacy API. The completion
counts for teachers are aggregates held only in a short-lived cache and handed to the browser;
they are not personal data and are not sent to the service. Quiz results, including the explanation fields of
contract v5.9, are derived when they are read and handed to the student's own browser; they are not stored by the plugin.
The quiz check script reads a user's attempts for the site administrator and stores and logs nothing.
Requests to export or delete data held by the service go to its operator. See
[docs/LIFECYCLE.md](docs/LIFECYCLE.md) for what happens on install, uninstall and
course deletion, and [SECURITY.md](SECURITY.md) for the threat model and how to
report a vulnerability.

## Limitations

- **The Moodle mobile app is not supported.** It shows the default course format.
  Mobile browsers work.
- **Maps are not part of Moodle backups.** A restored or duplicated course keeps the
  format and starts without a map, because maps live in the Rumbos service. The design
  for carrying them across is in
  [docs/DESIGN-backup-restore.md](docs/DESIGN-backup-restore.md).
- **Escape leaves full screen only when the focus is on the Moodle page.** Browsers do
  not deliver key presses from inside an iframe to the page that contains it. The
  **Exit full screen** button in the top-right corner always works.
- **Escape closes the popup from inside an activity only when nothing in the activity
  uses it** (an open Moodle dialog keeps it). The **Close** button always works.
- **The Moodle site must not strip `Sec-Fetch-*` headers** for the popup to look tidy
  (see [Activity popups](#activity-popups)).
- The height options are the only course-level options; the map itself is not stored in Moodle.

## Development

The repository contains the plugin at its root. Moodle itself is not included.

- `dev/` holds a moodle-docker setup that mounts this repository as the plugin. Start
  with `dev/setup.sh`.
- `dev/demo-stats.php` fills a course of the **local** dev site with demo students for the
  teacher heat map: 40 students (`--students=N`) who cannot log in, in the groups Demo A and
  Demo B, with varied completion states. It refuses to run unless the site address is
  localhost, running it again changes nothing, and `dev/` is not in the release ZIP:
  `mdc exec -T -u www-data webserver php public/course/format/rumbos/dev/demo-stats.php --courseid=4`.
- `RUMBOS_PERF=1` turns on the statistics performance check (1,000 students, 30 activities),
  which is skipped otherwise because building the course takes about half a minute:
  `mdc exec -T -e RUMBOS_PERF=1 webserver vendor/bin/phpunit public/course/format/rumbos/tests/local/course_stats_performance_test.php`.
- `pnpm test` runs the JavaScript protocol tests with plain Node. PHPUnit and Behat
  run inside the moodle-docker container.
- The compiled JavaScript in `amd/build` is committed. Rebuild it after changing
  `amd/src`, with Node 22 as Moodle requires.
- [docs/CI.md](docs/CI.md) describes the continuous integration workflow and how to
  run the code checks locally. [docs/AUDIT.md](docs/AUDIT.md) records what was checked
  against the Moodle 5.2 source.

Commits follow Conventional Commits.

## Licence

Copyright 2026 OBJ Digital. Licensed under the GNU General Public License, version 3
or later. See [LICENSE](LICENSE).
