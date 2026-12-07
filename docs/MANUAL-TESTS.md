# Manual tests

Things that automated tests cannot cover, with what was actually run and what was not.

## How the activity popup was tested

Moodle 5.2.4 development site (`dev/setup.sh`), Chrome on Windows 11, student account in a
Rumbos course with one activity of each type and automatic completion rules.

There is no Rumbos app on the test site, so the app was simulated in the browser: the
iframe's `contentWindow` was replaced by a hidden same-origin window, `rumbos:embed-ready`
and `rumbos:open-activity` events were dispatched to the host with the app's origin, and
everything the host sent to the app was recorded. The popup, the framed Moodle pages, the
clicks inside them and the completion data are real.

## Activity matrix

"Opens" means the activity loaded in the popup with the Moodle chrome hidden. "Closed"
means closing with the button sent `host-state` and then `host-overlay: false`, removed
the inert attribute from the page and put the focus back on the Rumbos iframe (this held
for every activity). Completion rules are in brackets.

| Activity | Opens | Interact / submit | Completion on the map | Notes |
| --- | --- | --- | --- | --- |
| Assignment, file upload (on submit) | yes | File added in the file manager, **Save changes** clicked: "Submitted for grading" | complete, also refreshed while the popup was open | The file was added by simulating a drop on the file manager's drop zone, not through the native file picker |
| Quiz (a finished attempt) | yes | Attempt started, answered, **Finish attempt**, **Submit all and finish** with the confirmation dialog: review page shown | complete after closing | At version 0.2.0 the refresh while the popup was open did not catch it (5 s throttle); the refresh on close did. Fixed since: see [Completion flow](#completion-flow) |
| SCORM (view) | yes | Package played in the player; **Exit activity** | complete | **Exit activity** loads the course page: the popup closed by itself and the map was not rendered inside it. SCORM display "Current window" (the default) was tested; "New window" was not |
| H5P activity (view) | yes | Opened and rendered | complete | Playing the content and the xAPI completion were not exercised |
| Custom certificate | **not tested** | | | `mod_customcert` is third party and was not installed |
| Page (view) | yes | Read | complete | |
| File, PDF (view) | yes | PDF viewer shown | complete | **Broken-page icon while the frame had a `sandbox` attribute**; works without it. This is why the popup frame has no sandbox |
| URL (view) | yes | Shows "Click on URL to open the resource" | complete | A link to another site would have loaded inside the frame. Now it opens in a new tab (checked on the link's `target`/`rel`; the opened tab itself was not inspected) |
| Forum (a post) | yes | Discussion added through the inline form with TinyMCE | complete | |
| Book (view) | yes | Opened | complete | Chapter navigation was not exercised |
| Lesson (reach the end) | yes | **Continue** twice to "Congratulations - end of lesson reached" | complete | |
| Choice (submit) | yes | Option selected, **Save my choice** | complete | |

Nothing in the matrix broke inside the frame on desktop Chrome.

## Other checks

| Check | Result |
| --- | --- |
| Open, then close with the **Back to the map** button | host-overlay true, then host-state and host-overlay false, in that order |
| Close with Escape pressed on the host page | same sequence |
| An activity's navigation to the course page | closes the popup, same sequence, and only one Rumbos container remains on the page |
| Background `inert` while open | page children are inert while open and restored on close |
| Chrome hidden in the popup | top bar, drawers, secondary navigation and footer are `display: none`; `#page` margins are 0; **Moodle's footer and pages outside the popup are unchanged** (the class exists only in the popup frame) |
| Mobile layout | The window could not be resized by the test tool, so a 390 px wide iframe on a Moodle page was used with the real popup module: the dialog filled the 390 x 640 frame, the title was truncated and the activity chrome was hidden. The **Back to the map** button wrapped onto three lines at first; fixed with `white-space: nowrap` |
| Editing mode (teacher account) | Editing off: the note "Turn editing on to modify the map." appears outside the iframe, `host-init` carried `mode: "student"` and the activity list stayed collapsed. Editing on (`edit=on`): `mode: "editor"`, no note, the core editor expanded below the map. Also covered by PHPUnit (`tests/local/access_test.php`) |

## Defaults for "open in a new tab"

`bigbluebuttonbn` and `lti` are listed by default. They were **not tested**: there was no
BigBlueButton server and no LTI tool on the test site. The default follows from how they
work (they run on another site that normally forbids framing). Adjust the list after
testing the actual tools in production.

## Not verified

- Real phones (iOS Safari, Android Chrome): on-screen keyboard behaviour, rotation, iOS
  scrolling and the `visualViewport` sizing were not tested.
- Firefox, Safari and Edge on desktop. The third-party-cookie reasoning in
  [DESIGN-activity-popups.md](DESIGN-activity-popups.md) was not reproduced.
- The tab focus trap (the invisible stops at both ends) and screen reader announcements.
- A new tab opened from the popup path: popup blockers decide this. Safari is the likeliest
  to block; the fallback then opens the activity in the current tab.
- A real Rumbos app sending `open-activity` after a click in its iframe (user activation).
- Custom certificate, Moodle's other activity types (workshop, glossary, database,
  feedback, wiki, survey) and the customized `format_popups` copy.
- A proxy or WAF in front of Moodle that strips `Sec-Fetch-*` headers: the popup would then
  show Moodle's full page chrome.
- Behat cannot check the hidden Moodle chrome: its site is `http://webserver`, which Chrome
  does not treat as trustworthy, so it sends no `Sec-Fetch-*` headers and the page hook
  correctly does nothing. The hook has PHPUnit tests and the layout was checked by hand
  above. The same run exercised the header-less path for real: the popup then shows
  Moodle's full page, and leaving through the course page still closes it (about 2 seconds
  on the development site, because the course page loads fully before the host can see
  it). Moodle served over plain HTTP on a host other than `localhost` behaves this way too.

## Completion flow

Moodle 5.2.4 development site, Chrome on Windows 11, a student in a throwaway Rumbos course with
five quizzes that have one numerical question and a grade to pass of 80 out of 100. The Rumbos
app was simulated as described above. "State" is what `format_rumbos_get_course_state` returned
for the student, read in a **separate PHP process** from the one that made the attempt (as the
AJAX call is), next to what Moodle's own `cm_completion_details` says for the same user.

| Completion condition of the quiz | Student does | State returned | Moodle's own overall state |
| --- | --- | --- | --- |
| None | Views, finishes an attempt | `none` | no completion information |
| View | Opens the quiz | `complete` | complete |
| Receive a grade | Finishes an attempt with a wrong answer (grade 0) | `failed` | failed: the "receive a grade" rule is reported as failed because the grade is below the grade to pass |
| Receive a passing grade | Wrong answer, then a right one in a new attempt | `failed`, then `complete` | the same |
| Receive a passing grade or complete all attempts (2 attempts) | Wrong answer; a second wrong answer | `incomplete`, then `failed` | the same: the overall state is failed although the "all attempts used" rule is met |

None of these conditions waits for a scheduled task: the quiz handles the submitted attempt in the
request that submits it. The exception is an attempt abandoned past its time limit, which the
scheduled task `mod_quiz\task\update_overdue_attempts` closes later; completion then changes with
nobody navigating anywhere.

The same quizzes were then taken **inside the activity popup**, the way a student would, with the
host's messages recorded with their timing:

- *Receive a passing grade*, a right answer: attempt page, summary page, confirmation dialog,
  review page. The popup was still open when `host-state` arrived with `complete`, about a second
  after the review page loaded (the 400 ms debounce plus the request). Earlier pages caused no
  message because nothing had changed. Closing the popup sent `host-state` and then
  `host-overlay { open: false }`.
- *View*: `host-state` with `complete` arrived about a second after the popup opened, before
  anything was clicked.

Also covered by PHPUnit (`tests/local/course_state_test.php`): view, grade, pass and fail are reflected
by the next state in the same test; a cache entry that another server left behind is not served; the
flag follows the course and the site setting.

### To repeat by hand

1. Create five quizzes, one for each condition above, with a grade to pass.
2. As a student, open each from the map (or from the course page), finish attempts as in the table
   and check the activity's colour on the map after each step, with the popup open and after closing it.
3. As a teacher with editing on, ask for the settings of an activity that never completes: a new tab
   opens on its settings with only "Completion conditions" expanded.

### Polled modules

`tests/behat/rumbos_activity_popup.feature` changes a page's completion in the background while its
popup is open: with the module in `pollmodules` the app is sent the new state within about 15 seconds,
with the list empty it is sent nothing until the popup closes. A real SCORM package or H5P content
reporting from inside its frame was **not** played; the poll is only known to react to a change in
Moodle's data. The cost of a poll is in [COMPLETION-STATES.md](COMPLETION-STATES.md#what-a-read-costs).

## Full screen

What was run, on Moodle 5.2.4, Chrome on Windows 11, desktop viewport 1536 x 735, with a stand-in
for the app (an iframe whose window records the host's messages; the app's own button was a 44 px
button 8 px from the top-right corner):

| Check | Result |
| --- | --- |
| Exit control geometry while full screen | Exactly the top-right 64 x 64 CSS px of the viewport (left 1472, top 0, right 1536, bottom 64) |
| What is at the corner | `elementFromPoint` at three points of the square returned the exit control (the app's button was hidden under it) |
| Stacking | The wrapper is `position: fixed; z-index: 1060`, above Moodle's top bar (1030), drawers (1015 and 1021), the "back to top" button (1000) and toasts (1051). Bootstrap popovers and tooltips (1070 and 1080) can still be above it, and they are transient |
| Exit by click | Left full screen, `host-fullscreen { on: false }` sent, page scroll position (120 px) restored, the control hidden again |
| Exit by Escape on the page | Same |
| A request to leave (`request-fullscreen { on: false }`) | Left, and answered with `host-fullscreen { on: false }` |
| The browser refusing its own full screen | The request after a real click did not enter the browser's full screen in this automated Chrome session; the overlay stayed and the app was told `on: true`, which is the designed behaviour for a refusal |
| Exit control label | `aria-label` and `title` "Exit full screen" |

Also covered by Behat (`tests/behat/rumbos_fullscreen.feature`): the control's size and corner and that
it is above the app, exit by click and by the app's request, and the messages sent. Escape is not in Behat: the key goes to the focused app frame there, as it does for a user (see the README).

The browser's own full screen was exercised in Behat (`tests/behat/rumbos_fullscreen_native.feature`,
Chrome 155 on Linux driven by Selenium) with a real click through the driver, which browsers require:
the full screen goes to the map's wrapper, opening an activity keeps it with the popup inside it, and
closing the popup leaves the map in full screen with the exit control in the corner. The request made
from a script with no click, as in the Chrome session above, is refused and leaves the overlay.

### Not verified

- **Leaving the browser's full screen with Escape** (the `fullscreenchange` path), with or without a
  popup open, was not exercised, nor was the browser's full screen in Chrome on Windows, Firefox,
  Safari or Edge. With a popup open Escape leaves the full screen and the popup stays; a second
  Escape closes it. The code is guarded so that every failure leaves the overlay.
- **Mobile.** iPhone Safari (no Fullscreen API for elements; the dynamic viewport units and the
  address bar), iPad Safari, Android Chrome (rotation, the on-screen keyboard) and the notch: not run.
  To check on a phone: ask for full screen, confirm the cross sits in the top-right corner, is large
  enough to tap and is not covered by the browser's bars, exit, and confirm the page scroll position
  is where it was; rotate while in full screen.
- **Keyboard and screen readers.** Tab reaching the exit control from the app frame, and the dialog
  announcement, were not tried.
- **Firefox, Safari and Edge on desktop.**

## Students, empty maps and size (release 0.3.0)

Moodle 5.2.4 (moodle-docker, PostgreSQL), real students enrolled by manual enrolment, requests made
from clean cookie jars with curl, and one student session in Chrome on Windows 11 (viewport
1536 x 735). The app at `https://rumbos.invalid` does not exist, so the iframe never loads and the
"saved" and "never saved" maps could not be observed; the app's part was played by the stand-in of the
Behat steps.

### Why students seemed to see nothing

| Scenario | Container | `iframe` | State function (AJAX) | Notes |
| --- | --- | --- | --- | --- |
| S1 course with a visible activity, real student | yes | yes | ok | the page itself is correct |
| S2 map never saved | not observable | not observable | ok | needs the real app; see below |
| S3 section 0 empty, no activities, real student | yes | yes | ok | the container does not depend on the sections |
| S4 every activity hidden, real student | yes | yes | ok | same |
| S5 app unreachable | yes, then replaced | removed after the timeout | ok | standard content shown; teachers get the notice |
| S6 manager **not enrolled**, switched to Student | **no** (before the fix) | **no** | **refused, "Edit the Rumbos map"** | `access::can_use()` was false |
| S6 manager enrolled, switched to Student | yes | yes | ok | enrolment kept it working |

Findings: the container is rendered by the format's own template above the standard content, whatever
section 0 holds, whether there are activities, and whether editing is on; "not inside the General block"
is not a cause. Nothing in `format.php` or the templates reads the sections or the editing mode. The
likely causes are two: a manager testing with "Switch role" (fixed), and a course whose map was never
saved, where the app has nothing to draw and the host had no way to know (fixed by `rumbos:no-content`,
which needs the app to send it). The second could not be reproduced without the real app.

### Size

| Check | Result |
| --- | --- |
| Reserved room before the app loads (auto, student, 1536 px window) | 441 px tall for a 784 px wide area (16 / 9), present before any script |
| Boost course page width | `limitedwidth` is added by `course/view.php`; main area 830 px. With the plugin rule the area went from 784 to 1126 px wide |
| Behat (`rumbos_size.feature`, Chrome on Linux) | fixed, percentage, site default, course over site, site maximum and minimum, small screen percentage, course form saving and refusing, automatic mode following the app's ratio, ignored in other modes, wider than 830 px |
| Backup and restore (PHPUnit) | a duplicate keeps the three options and is independent of its source |

### Not verified

- The real Rumbos app: nothing here shows what it sends for an unsaved or empty map.
- Firefox, Safari and Edge; real phones; the height transition by eye; a theme other than Boost
  (Classic, a child theme, a custom SCSS that changes the course page width).
- Moodle 5.3.


## Popup without site chrome (release 0.4.0)

Design and what is verified: [DESIGN-popup-full-bleed.md](DESIGN-popup-full-bleed.md). This
checklist is for the staging site with the real theme (Boost Union and its Additional HTML). The
selectors setting must be filled in first (see the design page).

For each activity type, open it from the map and check: **(a)** no site header, government bar,
accessibility widget or footer, **(b)** no blank band above the content, **(c)** one scrollbar
at most, **(d)** the activity fills the popup, **(e)** the activity works, **(f)** the progress on
the map after closing.

| Activity | Specific checks |
| --- | --- |
| SCORM (Rise / Storyline) | The player fills the height; there is **no second row** with Moodle's **Exit activity** / **Salir de la actividad** under the header; **Back to the map** and Escape keep the progress (see [SCORM exit](#scorm-exit)); completion shows on the map |
| H5P | The content fills the width and height; no double scrollbar |
| Page, file (PDF), URL | The page fills the popup; a PDF is shown inline |
| Quiz | Start, navigate with the navigation panel, finish; the review page closes cleanly |
| Assignment | Upload a file with the file picker (a modal inside the frame), submit |
| Custom certificate | Opens and downloads |
| Forum | Post a reply with the editor |
| Book | Next and previous chapters, the table of contents |

Gating (all with the popup closed unless stated):

| Check | Expected |
| --- | --- |
| Open the same activity URL in another tab while a popup is open | Full page, with the site chrome |
| Close the popup, open the activity URL in a new tab | Full page, with the site chrome |
| Wait 5 minutes with the popup open and no navigation, then go to another page in it | Chrome comes back (the marker expired) until the next popup |
| Popup mode `off` | Popup still works, with the chrome |
| Popup mode `css` | Activity keeps its own layout; only the selectors are hidden |
| Position `below-site-header` | The site header stays visible above the overlay; it works scrolled down the page and on a phone |
| A browser or proxy that strips `Sec-Fetch-*` | The selectors still hide the chrome once the page script runs; layout unchanged |

Browsers: Chrome and Firefox on desktop, Safari on macOS, Chrome on Android, Safari on iOS (the
on-screen keyboard must not cover the activity). Ask whether the government bar must stay
visible; if so use the `below-site-header` position with the bar's selector as the site header
selector.

## SCORM exit

Checked on the development site (Moodle 5.2.4, PostgreSQL, PHP 8.3, Chrome), logged in as a student, with
the Rumbos app played by the same stand-in window the Behat steps use. The package is a
**synthetic SCORM 1.2 package written for this test, not a Rise or Storyline export**: one SCO that keeps a
counter in `cmi.core.lesson_location` and `cmi.suspend_data`, with a button that sets them without
committing, and a switch for "also save on `pagehide`" (what some authoring tools do). What was stored
was read from `scorm_scoes_value` after each close, and the position was read again by reopening.

| Close with | Package saves on `pagehide` | Before the change (frame removed) | After (commit first) |
| --- | --- | --- | --- |
| Back to the map, 5 advances | yes | stored `p5`, `unload-n=5` | not repeated (same path as the row below) |
| Back to the map, 4 advances | no | **nothing stored**, not even the position | stored `p4`, `n=4` |
| Moodle's own exit link (hidden since this change), 4 advances | no | **nothing stored** | not applicable: the link is hidden; the host does not intercept it |
| Escape, 3 advances | no | not repeated (same code path as Back before the change) | stored `p3`, `n=3` |
| Reopen after Escape | | | counter 3, position `p3`, suspend `n=3`, status incomplete |
| Adapter refuses the commit (forced) | | | popup closed in 134 ms, one `console.warn` with the reason `refused` |
| Package called its own Finish, then Back | | | status `completed` kept; no warning (error 301 is treated as already saved) |

Also seen: the second row (**Exit activity**) was visible before the CSS fix and hidden after (computed
style `display: none`); the first CSS version did not hide it because Bootstrap's `d-flex` is `!important`.
The header is one row with the title and **Back to the map**.

Automated: Behat `rumbos_scorm_exit.feature` (Moodle's `singlescobasic` package) checks that no
**Exit activity** text is shown in the popup and that Back and Escape make the adapter receive a commit
before the popup is gone; `tests/js/safe_exit.test.mjs` covers the adapter outcomes.

### Not verified

- A real Rise or Storyline export. Their save timing (on every slide, on a timer, on unload) decides
  how much the commit adds; the synthetic package only shows that values set and not committed are
  saved by the new close and lost by the old one.
- **TERMINAR CURSO**: not in a package here, so its origin is inferred (not this plugin, not found in
  Moodle's English strings). Check it in the real package, and that it still works in the popup.
- SCORM 2004 in a browser (the 2004 adapter path is unit tested with a fake adapter only).
- H5P and quiz were read from core, not exercised (see the design note).
- Firefox, Safari and phones; whether `:has()` is available in the browsers the site must support.

## Completion statistics and downloads

Moodle 5.2.4, Chrome on Windows 11 driven through an extension, PostgreSQL 17. The course is the dev
course with `dev/demo-stats.php`: 40 demo students (16 in Demo A, 20 in Demo B, 4 in none, plus 2
older students), 11 activities with a completion condition and group mode "separate groups". The
Rumbos app was not available over https (see the limits below), so the host's own messages were driven
the way earlier tests did it: a hidden same-origin window stands in for the iframe's window and the
message events carry the app's origin.

**Teachers**, calling `format_rumbos_get_course_stats` as each user on the live database (a script run
inside the container, not the browser):

| Teacher | Group setup | "All" (group 0) | Demo A | Demo B |
| --- | --- | --- | --- | --- |
| Editing teacher (has `accessallgroups`) | separate groups | groups `Demo A, Demo B`, 42 tracked | 16 tracked | 20 tracked |
| Non-editing teacher in Demo A, viewstats allowed by a role override | separate groups | groups `Demo A`, 16 tracked (their group) | 16 tracked | refused: `invalidparameter` |
| Non-editing teacher in no group, same override | separate groups | no groups, 0 tracked, suppressed | refused | refused |
| Student | separate groups | refused: `nopermissions` | refused | refused |

Also covered by PHPUnit: a course without group mode (no restriction), suspended and deleted users,
every completion state, the minimum cohort, the cache and refresh, and that neither the response nor the
cache holds any name, e-mail or id.

**The bridge**, in the browser as the administrator on the course page:

| Case | Result |
| --- | --- |
| Editing off (student mode), `request-stats` | `host-stats { error: "capability" }` |
| Editing on, `request-stats` with no group | counts for everyone, 12 activities, the contract's fields and nothing else |
| `groupId` of Demo A | 16 tracked, `groupId` echoed |
| `groupId` that does not exist | `host-stats { error: "unavailable" }` |
| `groupId: "1"` (a string) | ignored, no reply |
| Three requests for one group together | three replies, one server call |
| `embed-ready` | `host-init` has no statistics in it |

**Downloads.** The plugin's real iframe, with its real `sandbox` attribute, was pointed at a stand-in page
(plain http, another origin) whose Export button clicks a blob link with the `download` attribute.

| Case | Result |
| --- | --- |
| `allow-downloads` present, popup closed, no overlay | The payload was written to the Downloads folder (as Chrome's temporary file, which it did not rename in this automated window) |
| Same, with the host's full screen overlay on | The same |
| `allow-downloads` removed (control) | Nothing was written |

**Not verified.** (1) The map's own Export and Import with the real Rumbos app: the app URL setting
needs https and the browser would not accept a self-signed certificate. (2) The **file chooser** for
the import: the control is in a cross-origin frame the extension cannot read, and a native picker
cannot be driven. The sandbox has no token that governs file inputs, but this was not observed. (3) The
**activity popup open** during a download. (4) The download in Firefox and Safari. (5) A teacher
granted `viewstats` through a *site* role rather than a course override, and a course with groupings.

## Delegating fullscreen and autoplay to the video player

Moodle 5.2.4, Chrome on Windows 11 driven through an extension. The plugin's own rendered
iframe was kept (attributes untouched) and only its `src` pointed at a plain-http stand-in
app (a different origin from Moodle) that nests a stand-in player on a third origin. The
app URL setting needs https, and the browser would not accept the self-signed certificates
needed for that, so the real https path (and with it the host's origin-checked messages) was not run.

| Case | `allowsFeature('fullscreen')` / `('autoplay')` in the player | Unmuted `play()` with no gesture |
| --- | --- | --- |
| `allow="fullscreen; autoplay"` + `allowfullscreen` (now) | true / true | allowed |
| The same, host CSS overlay classes applied by hand | true / true | allowed |
| `allow="fullscreen"` only (before) | true / **false** | `NotAllowedError` |
| The now value, but the app's response sends `Permissions-Policy: fullscreen=(), autoplay=()` | false / false | `NotAllowedError` |

Not observed: the real browser full screen. In this automated window `requestFullscreen()`
fails with `TypeError: not granted` **even on a top-level page with no iframes**, so it says
nothing about the attributes. The popup open and closed was not exercised either, because it
needs the app's messages. Firefox and Safari were not run.

## Welcome flow progress and quiz results (release 0.6.0)

Moodle 5.2.4, Chrome on Windows 11 driven through an extension, PostgreSQL 17. Course "wf" with five quizzes (plain,
password, time limit 5 minutes, "secure window", hidden grade), `student1` and `teacher1` (local test accounts). The Rumbos
app was not reachable: the app URL needs https and the browser would not accept a self-signed certificate, so the host
was driven the way earlier tests did it (a hidden same-origin window stood in for the iframe's window and the message events
carried the app's origin). The fake app server and the seed script were kept outside the repository.

| Case | Result |
| --- | --- |
| Student, `request-flow-progress` | `persistent: true`, `quizThreshold: 80`, items as stored |
| `flow-step-done` twice (same step and revision, second says `fallback`) | Both answered with the refreshed progress; one row, `completed`, earliest time |
| Step key `bad key!` | Ignored, no reply |
| `flow-reset` while the page is in student mode | `host-flow-progress { error: "readonly" }`, nothing deleted |
| `request-quiz-result` for a quiz with no attempts, a hidden-grade quiz, an unknown cmid | zeros and nulls; zeros and nulls; `not_found` |
| `embed-ready` | `host-init` has no progress or quiz data |
| Attempt in progress | `inProgress: true`, `attempts: 1`, `finishedAttempts: 0` |
| Finish the attempt in the overlay, close it | The host sends only `host-state` and `host-overlay { open: false }`; the app asks again and gets `finishedAttempts: 1`, `percent: 100`, `passedThreshold: true` |
| Quiz with a password | The password form appears inside the overlay and the attempt starts there |
| Quiz with a time limit (5 minutes) | Works in the overlay; see the next section |
| Quiz with "Full screen popup with some JavaScript security" | **Correction (see [SECURE-WINDOW-QUIZZES.md](SECURE-WINDOW-QUIZZES.md)):** the button opens a separate window, and the attempt can be completed there; finishing reloads the overlay frame and closes the window. The earlier "not supported" was a conclusion from seeing the overlay stay on the view page, not a failure. It does fail if the overlay frame is sandboxed without `allow-popups`, and the popup navigates to the quiz page instead of closing if the overlay was closed first |
| Privacy | Context found for the user, rows deleted by `delete_data_for_user` on the live site; export, user-list and course deletes by PHPUnit |
| Upgrade | Table dropped and version set back to 0.5.1: the upgrade step recreates the table and both indexes |

PHPUnit covers the access control and every guard (guest, "log in as", user outside the course, hidden item, hidden grade,
hidden until a date, review options, course hiding grades, no grade view capability, no attempts, in progress, abandoned,
preview, pending manual grading, the four grading methods), the row cap, the idempotence, the rate limit, the
reset capabilities and that no answer holds data about other users.

**To run the matrix by hand:** a student (progress persists, quiz result appears), a teacher in editor mode (reset works),
a guest (`persistent: false`, writes answered `readonly`), "Log in as" a student (same), a quiz whose grade is hidden
(`percent` and `passedThreshold` are `null`), a quiz with a password (works in the overlay), the secure window quiz
(opens a separate window).

**Not verified.** (1) The real Rumbos app and a real iframe: all messages were injected. (2) The privacy **export**
on the live site (the writer only runs under PHPUnit in a plain CLI script); (3) the expiry of an attempt with Moodle's
cron running (the dev site has no cron); (4) Behat; (5) Moodle 5.3 and MariaDB (only 5.2.4 with PostgreSQL ran).

### Teacher, manager and administrator finishing the check-in quiz, and finishing without submitting (release 0.6.0)

Moodle 5.2.4+ (`0c7a1c05f`), PostgreSQL 17, the dev site with one quiz set like the production one (browser security None, no
password, no time limit, unlimited attempts, "Highest grade", deferred feedback). The real HTTP flow (login, `startattempt.php`,
`processattempt.php`, the AJAX service) for `student1` and `teacher1`; the other accounts through the same core functions
those pages call. The table of every account and the core references is in [QUIZ-PREVIEW-ATTEMPTS.md](QUIZ-PREVIEW-ATTEMPTS.md).

| Case | Rows in `quiz_attempts` | Result of `format_rumbos_get_quiz_result` |
| --- | --- | --- |
| Student finishes | `finished`, preview 0 | `finishedAttempts: 1`, `percent: 100`, `reason: ok`, `canAttempt: true`, `previewAttempts: 0` |
| Student presses "Finish attempt ..." and **stops there** | `inprogress`, preview 0 | `finishedAttempts: 0`, `inProgress: true`, `reason: in_progress` |
| Editing teacher finishes | `finished`, **preview 1** | `finishedAttempts: 0`, `previewAttempts: 1`, `canAttempt: false`, `reason: cannot_attempt` |
| Non-editing teacher, manager finish | `finished`, **preview 1** | the same as the editing teacher |
| Site administrator finishes | `finished`, **preview 1** | `finishedAttempts: 0`, `previewAttempts: 1`, `canAttempt: true`, `reason: preview_only` |
| Student and teacher roles in one course | `finished`, **preview 1** | `finishedAttempts: 0`, `reason: preview_only` |
| Teacher or administrator with the role switched to Student, finishes | `finished`, preview 0 | `finishedAttempts: 1`, `reason: ok` |
| Administrator with an earlier **open preview**, then switches and finishes | the preview is resumed and finished, preview 1 | `finishedAttempts: 0`, `reason: preview_only` |
| Teacher starts a second time | the earlier preview is **deleted** and a new one starts | `previewAttempts: 1` (never grows) |

**To run it by hand:** open the quiz as a student (button "Attempt quiz now"), as a teacher (button "Preview quiz now"), press
"Finish attempt ..." and "Submit all and finish", and compare `request-quiz-result` or `cli/quiz_check.php --cmid=<id>
--username=<user>`. **Not verified:** the Rumbos app showing the reason (out of scope here), Moodle 5.3 and MariaDB, the Moodle
**"Log in as"** attempts, and a production Moodle.

### A time-limited attempt in the overlay

Quiz with a 5 minute limit and "Open attempts are submitted automatically" (the default). The student starts the attempt in
the overlay, closes the overlay halfway, comes back, closes it again and the limit passes with the overlay closed. The page
was not otherwise touched. `inProgress` and `finishedAttempts` are what `request-quiz-result` answered at each moment.

| Moment (seconds after the attempt started) | What happened | `attempts` | `finishedAttempts` | `inProgress` |
| --- | --- | --- | --- | --- |
| 0 | Attempt started in the overlay, the timer shows 0:04:56 | 1 | 0 | true |
| 29 | Overlay closed halfway | 1 | 0 | true |
| 38 | Overlay opened again, "Continue your attempt", the timer shows 0:04:18 (it did **not** stop while the overlay was closed) | 1 | 0 | true |
| 107 and 365 | Overlay closed; at 365 s the limit had passed 65 s earlier | 1 | 0 | **true** |
| about 400 | The overlay opens the quiz page | 1 | 1 | false |

- **The attempt is not delivered by itself.** Moodle submits an expired attempt when something processes it: the scheduled
  task `mod_quiz\task\update_overdue_attempts` (cron), or anyone opening the quiz or the attempt page. The database was polled
  every 30 seconds and the attempt stayed `inprogress` for 84 seconds after the limit, until the overlay opened the quiz page;
  at that moment it became `finished`, with the finish time set to the **end of the time limit** (not to the time of the view),
  a grade of 0 and `percent: 0`, `passedThreshold: false`. The dev site has no cron, so how soon the task does it on a real site
  was not measured; it runs every minute by default.
- **Consequence for the app.** After the limit, `inProgress` can stay `true` until Moodle processes the attempt. The app must
  not treat `inProgress: true` as proof that the student is still working: open the quiz again (which finishes it) and ask
  again.

## Result passback and completion (release 0.6.1)

Run on a course set up with `cli/configure_course.php` (see [RESULT-PASSBACK.md](RESULT-PASSBACK.md)), with the real backend
or with `dev/sign-test-statement.php`. Check the gradebook, the course completion report and the certificate after each row.

| # | Scenario | Expected |
| --- | --- | --- |
| 1 | Student passes the check-in | `200 completed`; grade item holds the percent; course complete; certificate available |
| 2 | Student fails the check-in, fails the final, passes the final on the third attempt | `recorded`, `recorded`, `completed`; the grade is the best percent; complete once |
| 3 | Student passes, then a worse attempt is reported | `recorded`; the grade stays at the best; still complete |
| 4 | Teacher (editing, non-editing), manager or administrator in preview, also enrolled as student | `422 role_not_allowed`; nothing recorded; audit row written |
| 5 | Backend sends while the course is not set up, or completion is off | `503`; the backend keeps the result and retries after the course is set up |
| 6 | Same statement sent twice; same attempt with a new `jti`; same `jti` with another payload | `already_applied`; `already_applied`; `409` |
| 7 | Tampered, expired, unknown key, wrong issuer, audience or tenant | `401`; audit row; nothing recorded |
| 8 | Exactly 80.00 under the rule "strictly more than 80" | Not passed: `passed` is the backend's decision; Moodle's grade to pass shows 80.01 |
| 9 | Revert (`--revert --apply`), then a statement | `503 course_not_configured`; completions that already happened remain |

**Not verified here:** the certificate (it is a third-party plugin that was not installed), the real backend sender and its
clock, and Moodle 5.3.

## Level prerequisites

**NOT RUN yet.** The PHPUnit tests cover the decision, the assertion and the rendered page; nothing below has been done in a browser. Fill in
the table when it is. Set up: chain `A1,A2` (two courses with ID numbers, completion criteria in A1), switch on, a running Rumbos app.

| Case | Expected | Chrome | Safari | Small phone |
| --- | --- | --- | --- | --- |
| Student enrolled in A1 and A2, A1 **not** complete | A2 shows "This level is locked" with a link to A1; no iframe | not run | not run | not run |
| Same student after A1 is marked complete | A2 shows the map after a reload | not run | not run | not run |
| Student enrolled in A2 only | Locked message, **no link** to A1 | not run | not run | not run |
| Editing teacher of A2 | Map as always | not run | not run | not run |
| Administrator (not enrolled) | Map as always; after "Switch role to Student" the locked message | not run | not run | not run |
| Student with the exception role in A2 | Map opens; A3 (if any) still locked | not run | not run | not run |
| Predecessor without criteria (or completion off) | Retry message, **Reintentar** reloads; error in the server log | not run | not run | not run |
| Switch off | Everybody gets the map, as before | not run | not run | not run |

Also check on a phone: the message and the buttons are readable without horizontal scrolling, and the activity list stays collapsed.

### The locked message and its override

**NOT RUN yet.** The PHPUnit tests cover the default, the override, escaping and the names. Set up as above.

| Case | Expected | Chrome | Small phone |
| --- | --- | --- | --- |
| Student enrolled in B2 only, default text | "Debes completar el nivel anterior (name) para acceder a este nivel.", no link, no iframe | not run | not run |
| Same student after the previous level is marked complete | The map, after a reload | not run | not run |
| Student enrolled in both, previous not complete | Same text, with the link button to the previous course | not run | not run |
| Editing teacher or administrator | The map; never the message | not run | not run |
| Text saved as `Primero termina {previous}.` | That text with the name, on the page and in the answer of the launch web service | not run | not run |
| Text with `<b>x</b>` typed in the setting | The setting refuses to save it | not run | not run |
| Setting emptied | The default text again | not run | not run |
| Long text (500 characters) on a small phone | Wraps, no horizontal scrolling | not run | not run |

## Final-exam gate support: `uid`, the closing flow, the override, the staging helper

**Status: not yet run by hand.** The PHPUnit tests ran on Moodle 5.2.4, PostgreSQL 17 (see the report of the change); this
matrix needs a staging site, a real enrolled test student and the deployed Rumbos service, which the development
environment did not have. Fill in the result column when it is run. Order matters: the service first, see
[FINAL-EXAM-GATE.md](FINAL-EXAM-GATE.md).

Setup: a staging site with `$CFG->format_rumbos_staging_tools = true;` in config.php, a Rumbos course with completion
enabled and three SCORM activities (two that track completion, one that does not), one hidden SCORM that tracks
completion, one restricted SCORM that tracks completion, `student1` enrolled, `teacher1` editing teacher.

| Case | Expected | Result |
| --- | --- | --- |
| Setting "Send the Moodle user id" off (default): admin preview | Claims are `iss aud sub course role iat exp jti`, no `uid` | not run |
| Setting on: admin preview | The same plus `uid`, an integer equal to the administrator's id | not run |
| Setting on: open the course as `student1`, decode the assertion the service received | `uid` is `student1`'s id, `role` is `student` | not run |
| Setting on, assertion edited to another `uid` | The service refuses it (bad signature) | not run |
| Setting turned off again | The next assertion has no `uid` | not run |
| Service account, call (a) and (b) of the verification | `True`; every tracked SCORM listed, including the hidden and the restricted one | not run |
| Staging helper, dry run, `--state=complete` | Lists the tracked SCORM activities, changes nothing | Partly (L, 2026-11-27): after the D37 fix it listed the two SCORM and reported that nothing was changed |
| Staging helper, `--apply`, then call (b) | Every tracked SCORM `state` 1; `overrideby` is the administrator | not run |
| Staging helper, `--state=incomplete --apply`, then call (b) | `state` 0 | not run |
| Staging helper on the production site (no flag) | Refuses, exit code 3, nothing changed | not run |
| Staging helper with `teacher1`, with a user who is not enrolled, with a suspended student | Refuses each | not run |
| As a teacher, *Reports > Activity completion > Override* one SCORM for `student1` | The service reads `state` 1 for it on its next call; the Moodle log has the completion event naming the teacher | not run |
| Closing flow: finish two content steps, escape the final exam step, reload | Rows `completed`, `completed`, `fallback`; the app shows the same after reload | not run |
| Closing flow: complete the final exam step after the escape (same revision) | The row stays `fallback` | not run |
| Privacy export and erase for `student1` | The closing rows are in the export and gone after the erase | not run |


## Moodle activities in a flow and auto-complete (contract v5.11; run on staging first)

**Run partly on 2026-11-27, on a local site only** (L): Moodle 5.2.4+, PHP 8.3, PostgreSQL 17, plugin 2026112401 from the
source, at `http://localhost:8085`, one new test course and student. Statements came from `dev/sign-test-statement.php`
(RS256), **not from the Rumbos service**. No Rumbos map was created and the app did not run. (B) means headless Chrome
158, driven over the DevTools protocol with a throwaway profile, with a stand-in window playing the app, as the Behat
steps do. Staging, other browsers and phones were not run.

Needs a Rumbos course with a PDF file resource in each display mode, a page, a URL, a quiz, a hidden page, `student1`
enrolled, `teacher1` editing teacher, two tracked SCORM activities, and a way to send a signed result statement
(`dev/sign-test-statement.php`).

| Case | Expected | Result |
| --- | --- | --- |
| As `teacher1` with editing on, send `rumbos:request-activities` | `host-activities` lists the page, URL, PDFs and the hidden page (`visible: false`), not the quiz | not run |
| As `student1`, send `rumbos:request-activities` | `host-activities` with `error: "capability"`, and `host-init` had no `activities` | Passed (L, B): `error: "capability"`; `host-init` had only `{"activity": true}` |
| As `student1`, `rumbos:activity-open` for each PDF display mode | `host-activity-opened`, and the PDF is visible in the overlay every time | Passed (L, B): all seven, see the table below |
| Overlay: Tab, Shift+Tab, Escape, the close button | The focus stays inside, Escape and the button close it, the focus returns to the page, the page does not scroll behind | Partly (L, B, on a page activity): focus stayed in the dialog after 4 Tab and 4 Shift+Tab; Escape closed it with the focus on the close button (not tried from inside the activity); the button closed all seven PDFs (clicked by script); the focus returned to the app frame; `body` had `overflow: hidden` (scrolling not tried by hand) |
| After closing | `host-activity-closed` with the same `cmid` | Passed (L, B): the same `cmid`, for all seven PDFs and the page |
| `activity-open` for the hidden page, the quiz, an id from another course, an id that does not exist | `open-failed` with `forbidden`, `unsupported`, `not_found`, `not_found` | Passed (L): `forbidden`, `unsupported`, `not_found`, `not_found` in the browser; the id of another course used there did not exist, so that case was repeated with a real one on the server function: `not_found` |
| An `activity-open` with a `url` and no `cmid` | Nothing happens, no reply | Passed (L, B): nothing, no reply |
| Any message in the browser console log of the host | No address in any message either way | Partly (L, B): no address in the activity messages the stand-in received; other messages and the console were not checked |
| A PDF resource with "view" completion: open it in the overlay | The activity shows as viewed in the completion report | Partly (L): requesting each overlay address over HTTP as the student turned the activity complete in the database; the embed page showed "Done: View" in the browser; the completion report was not opened |
| Auto-complete off (default): send a signed passing statement | The result is applied, no SCORM changes | Passed (L): `200 completed`, course complete, no activity completed |
| Auto-complete on: send a signed passing statement | Both SCORM are complete, "overridden by" the administrator, one log event each naming the statement | Passed (L, read from the database): both SCORM, the seven PDFs, the page and the URL complete, `overrideby` the administrator, 11 log events; the quiz, the forum and the hidden page untouched. The completion report and the content of the events were not opened |
| Send the same statement again | `already_applied`, no new event, no change | Passed (L): `already_applied`, still 11 events, same states |
| Send a failing statement | No SCORM changes | Passed (L): `200 recorded`, no activity completed |
| Student with a hidden SCORM | It stays incomplete | not run |
| Turn auto-complete off again | New passes change nothing; completions already made stay (clear them in the completion report) | not run |
| Stop the database write for one activity (staging only) | The result is still applied, an error event appears in the logs, the cron retries | not run |

### PDF display modes in the overlay (2026-11-27, L)

The HTTP columns are what the overlay address answered to the student. "On screen" is a screenshot of the overlay showing
the PDF's own text, in headless Chrome's PDF viewer.

| Display mode | Overlay address | HTTP answer | On screen (B) |
| --- | --- | --- | --- |
| Automatic | `mod/resource/view.php` | redirect to the file, `application/pdf`, inline | yes |
| Embed | `mod/resource/view.php` | the Moodle page that embeds the file (`text/html`) | yes, inside the Moodle page, below "Completion requirements" |
| In frame | the plugin's `resource.php` | redirect to the file, `application/pdf`, inline | yes |
| New window | the plugin's `resource.php` | redirect to the file, `application/pdf`, inline | yes |
| Force download | the plugin's `resource.php` | redirect to the file, `application/pdf`, inline | yes |
| Open | `mod/resource/view.php` | redirect to the file, `application/pdf`, inline | yes |
| In pop-up | the plugin's `resource.php` | redirect to the file, `application/pdf`, inline | yes |

## Test-student reset (staging tool)

Run on 2026-11-27 on the local site (L above), on the same course after the pass that completed 11 activities, with two
flow rows, one inserted SCORM attempt with one track, and one override of a forum made without the plugin.

| Case | Expected | Result |
| --- | --- | --- |
| No staging flag | Refuses, exit code 3 | Passed |
| Flag in config.php | Runs | **Failed at first** (it refused: D37), passed after the fix |
| Dry run | Lists the rows and overrides, changes nothing | Passed: 2 rows, 11 overrides, the forum listed as unrecorded; counts unchanged |
| `--apply` | Rows deleted, the 11 recorded overrides set to incomplete, evidence kept | Passed: flow rows 2 to 0; completed activities 12 to 1 (the forum); attempt, track, 2 grades, 3 results and course completion unchanged |
| `--apply` again | Nothing left to do | Passed |
| A user who is not enrolled (the administrator) | Refused | Passed: "Invalid user", exit code 1 |
| The student then opens each PDF, and the SCORM player (all with view completion) | Moodle can complete them again, as the command warns | Observed: each became complete again, no longer an override. The SCORM's overview page alone did not; the player records the view |
| Editor or suspended student; no log store | Refused; nothing reverted | not run by hand (PHPUnit only) |

## Result passback, local run (2026-11-27)

Partial run of "Result passback and completion", on the local site (L above), with the development signer.

| Statement | Observed |
| --- | --- |
| Failing check-in, 40.00 | `200 recorded`; result grade 40; course not complete |
| Passing statement with a tampered signature (`--tamper`) | `401 bad_signature`, in the audit table; nothing else changed |
| Passing check-in, 90.00 | `200 completed`; grade 90; course complete |
| Passing final, 85.00 | `200 recorded` (already complete); grade stays 90 |
| The same statement again | `200 already_applied`, in the audit table |

The certificate, preview roles, the unconfigured course, expiry and the real service were not run. **The real service's
statements would be refused**: see [DESIGN-restart-from-zero.md](DESIGN-restart-from-zero.md#together-with-the-services-restart-document).

## Result passback with the service's signer and sender (2026-11-27, local)

On the local site only (Moodle 5.2.4+, plugin from the source of this change). The statements were built, signed and
posted by the **service's own code** (`app.passback.statement.claims_for` and `sign`,
`app.mirror.attempt.attempt_claims`, `app.mirror.statements.definition_claims`, `app.passback.http.HttpMirrorPort`,
`rumbos-backend` at `652c29e`), run from a script with a throwaway key. The deployed service, its outbox worker, its
production key and staging were **not** run. The exam was the service's made-up test form. The JWK was made with
`cli/ec_public_jwk.php`; auto-complete was on; one new student.

| Sent | The service's sender concluded | Moodle, observed |
| --- | --- | --- |
| Definition, acknowledgement off | transient (503), would retry | nothing stored; audit `definition_not_supported` |
| The same definition, acknowledgement on | accepted | nothing stored; audit `definition_not_stored` |
| Fail 40, check-in (schema 1) | accepted | grade 40; course and activities not complete |
| Pass 90, `completes_course` false | accepted | grade 90; course and activities not complete |
| Pass 80.20, final (schema 2 attempt) | accepted | course complete; 11 activities complete; grade stays 90 (best) |
| The same claims signed again | accepted | `already_applied`; nothing changed |
| Another key under the same `kid` | permanent (401) | `bad_signature`; nothing changed |

## Native quiz mirror

*Historical: run with the earlier provisional format and `mirror.php`, which no longer exist. The current run is
[below](#native-quiz-mirror-on-the-services-contract-2026-11-27-local).*

Run on the development site (Moodle 5.2.4, PostgreSQL 17) with real HTTP posts to `mirror.php` and `passback.php`, signed
by `dev/sign-test-mirror.php` and `dev/sign-test-statement.php`, on enrolled test students, for the check-in and the final.
The messages are **fixtures**: the service's export contract does not exist yet. Not run on staging.

| # | Scenario | Result (dev site) |
| --- | --- | --- |
| 1 | Definition of a published version, check-in and final | `200 created`; a hidden quiz, grade 0, no completion, no grade item; a student has neither the attempt nor the view capability |
| 2 | The same definition again | `200 already_mirrored`; still one quiz |
| 3 | Attempts below (79.76), at (80.00) and above (80.10) the threshold | `200 written`; quiz attempts finished, not preview, numbered 1, 2, 3, totals 79.7619, 80.0000 and 80.0952 of 100 |
| 4 | The same attempt again | `200 already_written`; no second quiz attempt |
| 5 | New content version | `200 created`; a second quiz; the old attempts stay in the first |
| 6 | Tampered signature | `401 bad_signature`; nothing written |
| 7 | A teacher's attempt | `422 role_not_allowed` |
| 8 | A student the course does not have | `422 unknown_user` |
| 9 | Mirror at 80.00 (service: fail) and at 80.10 (service: pass), then the passback of each | After the mirror alone the course is **not** complete and no result is recorded; the passback `recorded` the 80.00 and `completed` the 80.10; the gradebook has only the course total and "Rumbos result" |
| 10 | Upgrade step: drop the four tables, lower the version, run the CLI upgrade | The tables are back at 2026112300 |

**Not verified here:** the responses report rendered in a browser, a real enrolled student opening the quiz URL in a
browser, backup and restore of a course with mirror quizzes, the real backend as sender and its retry behaviour, and
Moodle 5.3. The two bugs this matrix found (the engine call that is only for unit tests, and a transaction left open after
a failure) were invisible to PHPUnit.

## Native quiz mirror on the service's contract (2026-11-27, local)

On the local site only (Moodle 5.2.4+, PostgreSQL 17, plugin from the source of this change), upgraded with the CLI from
`2026112401` to `2026112701`. That site still had the four tables of the provisional mirror with old rows, so the run did
not create them; the PHPUnit upgrade test does. Statements were built, signed and posted by the **service's own code**
(`claims_for`, `attempt_claims`, `build_definition`, `definition_claims`, `sign`, `HttpMirrorPort`; `rumbos-backend` at
`02e1e35`) with a throwaway key. The exams were the service's made-up two-section form and its four published check-in
forms (A1, A2, B1, B2), read in memory. New test students in one course; auto-complete on. **Not run:** the deployed
service, its outbox worker (so its ordering and backoff are not covered), its production key, staging.

| Sent | The service's sender concluded | Moodle, observed |
| --- | --- | --- |
| Definition, mirror off | transient (503 `mirror_not_enabled`) | nothing stored |
| Attempt 80.20, mirror off | transient (503, `applied: true`) | grade 80.20, course and 11 activities complete; no mirror attempt |
| Mirror on: definition, then again | accepted, accepted | `definition_stored`, `definition_already_stored`; one definition |
| That attempt again | accepted | `already_applied`, `mirrored`; one native attempt, which also made the quiz |
| A new attempt 80.20 of a known definition | accepted | `completed`, `mirrored` |
| The byte-identical token, then the same claims signed again | accepted, accepted | `already_applied`, `already_mirrored`; the native attempt unchanged |
| B2 attempt 70.00 **before** its definition | **unknown definition** (409) | grade 70, not complete; no mirror attempt |
| B2 definition, then the same attempt | accepted, accepted | `definition_stored`; `mirrored` |
| Failing attempt 35.10 | accepted | `recorded`, not complete; mirrored |
| **Exactly 80.00** (`passed: false`) | accepted | grade 80, course not complete, 0 activities complete; native total 80 |
| A hand-made `preview: true` attempt (the service never sends one) | permanent (422 `preview_not_accepted`) | no result, no grade, no mirror attempt |
| Another key under the same `kid` | permanent (401) | nothing |
| A1, A2 definitions and attempts, written text on | accepted | essays hold the text |
| B1 definition and attempt, written text off | accepted | essays have the mark and the "not sent" comment, no response |
| B2 attempt made over 64 KB with the text on | accepted | the service dropped the text (`truncated: true`), kept all 48 answers; the comment names the size limit |

- **Answers and marks:** for four native attempts (the made-up form at 80.20 and 80.00, B2, and A1 with text), every
  response and mark was compared with what the service's builder sent: 165 questions, no difference. No attempt was
  flagged `diverged`.
- **Hidden:** the five new quizzes are not visible, have maximum grade 0, no completion and no grade item, and their
  maximum marks total 100. For five of the students: not visible to them, no view, attempt or review-own capability.
- **One grade:** those students have "Rumbos result" and the course total, nothing else.
- **Off by default:** checked by unsetting the setting here; a new install and the upgrade leaving it off are covered by
  PHPUnit.
- **Not verified:** Moodle's quiz reports in a browser (the local site asked for a login, which was not entered), a
  student opening the quiz address in a browser, backup and restore, and a half-way write failure with this format.
- **Left on the local site:** its settings were restored (its own mirror setting was on before the run and is on again),
  the temporary files removed. The test students (ids 15 to 24) with their results and grades, five definitions, five
  hidden quizzes in course 8 and their attempts remain. **The definitions and quizzes of the four real forms hold their
  answer keys** in that local database.


## `activity-closed` and the fresh completion read (staging, contract v5.12)

Not run yet: it needs staging, a test student and the Rumbos app that listens to the messages. Needs a course with one
SCORM that tracks completion and one page or PDF resource that tracks "view", and a test student (not a real one).

1. Sign in as the test student and open the map with the browser console open on the **host page** (not the iframe).
   Paste `window.addEventListener('message', (e) => e.data?.type?.startsWith('rumbos:host-') && console.log(e.data.type, e.data.cmid ?? e.data.open))`.
2. Open the resource from the map. Expect, in order: `rumbos:host-overlay true`, `rumbos:host-activity-opened <cmid>`.
3. Close it with the Back button. Expect `rumbos:host-overlay false` then `rumbos:host-activity-closed <same cmid>`, **once**.
4. Repeat opening and closing with Escape, and with the resource's own "Back to course" link: each close gives exactly one
   `closed` with the same cmid.
5. Open the SCORM, finish it inside the package (or make it report completed), then press Back. Expect one `closed`, and
   the Back must not be slower than about 5 s even when the Moodle call is slow (throttle the network to "Slow 3G" in the
   browser's tools to see the limit).
6. If the app opens an activity of a flow step, do the same: `opened`, one `closed`.
7. In the Rumbos service, right after the `closed` of step 5, ask for the closing state with a fresh read. Expect the SCORM
   counted as complete in `remaining_count` (it was read from Moodle just now, bypassing the 15 s cache, but not more often
   than every 5 s per student); without a fresh read, within 15 s (`CLOSING_COMPLETION_TTL_SECONDS`).
8. Reload the page with an activity open: nothing is sent and the new page starts with no activity open.

Write down what each step showed, with the time of the SCORM's last commit and of the first read that counted it.

## Focus mode on a real phone (host contract v5.13)

Not run yet: it needs a phone and a staging course with a SCORM that tracks completion and the Rumbos app that handles
`host-suspend` and `host-resume`. Playwright covers Chromium and WebKit with emulation (`pnpm test:browser`), but WebKit
cannot be pinch-zoomed from a test, and an emulated keyboard is only a smaller window, so this checklist is the proof for
iOS Safari and Android Chrome. Use a test student. Write down the device, the browser version and what each step showed.

For each of **iOS Safari** and **Android Chrome**:

1. Open the course page and the map. Move or select something on the map, and note the zoom and the selected level.
2. Tap a SCORM from the map. Expect the activity full screen with the "Back to the map" bar, and **no part of the map**
   anywhere, also at the edges and under the bar.
3. **Pinch-zoom hard** inside the activity (to the maximum), then drag the zoomed view to every edge, top and bottom
   included. The map must never show. This is the exact report. Zoom out again.
4. **Rotate** to landscape and back, with the activity open. The map must not show during or after the turn.
5. **Open the keyboard** (tap a text field in the activity, if it has one), then close it. The map must not show, and the
   bottom of the activity must not stay under the keyboard.
6. On Android, **press Back**: first it goes back through the pages you visited in the activity, then it closes the
   activity and shows the map. On iOS use the "Back to the map" button (Safari has no Back button gesture inside a page
   the same way; if the swipe-back gesture closes the activity too, note it).
7. Close with **"Back to the map"**. Expect the map exactly as in step 1: same position, selection and zoom, and
   animating again (the app resumed).
8. Open the SCORM again and finish it inside the package (or press its exit). Expect the map back, the same way.
9. Open the SCORM and **reload the page** in the middle. Expect the map, with no leftover dialog; note whether Back then
   needs an extra press (the history entry of the activity is kept by a reload).
10. Open the SCORM, **switch to another app and come back**, and also lock and unlock the phone. Expect the activity
    still open, or the map if it was closed; never a blank screen.
11. Open the SCORM with the connection throttled or off (an activity that does not load): after at most a minute the map
    returns with the message "The activity did not load".
12. In the browser's developer tools (remote debugging) look at the host page's console: no errors from `format_rumbos`.

## Custom certificate as a closing step

**The table has not been run on a real site with the Rumbos app.** What was run: a local Moodle 5.2.4 with
`mod_customcert` 5.2.14, the plugin's own overlay and a stand-in app that only sends and records messages. Desktop Chromium
and WebKit, emulated Pixel 7 and iPhone 14 (not real phones), and installed Google Chrome, headless:

- With both deliveries the certificate button was answered with the PDF, the overlay stayed, its button closed it, the map
  came back, and the app got `overlay`, `activity-opened`, `suspend`, `overlay: false`, `activity-closed`, `resume`, once.
- Installed Chrome showed the inline PDF inside the overlay. The other four downloaded it, as headless engines do.
- A certificate restricted by date answered `forbidden`, with no overlay and no console error.

Not covered by that run: the app itself, Android Back, Escape with the PDF viewer focused, and a certificate with content.

Needs a Moodle with `mod_customcert`. Course setup: a certificate whose template has at least one page (with none, the
module answers nothing), with "Restrict access" on what earns it, no "Required time", and a closing flow whose last step
points at it. Moodle's own restrictions do not include "course completion"; that one is a third party condition
(`availability_coursecompleted`). Two students: **S1** meets the restriction, **S2**
does not. A2, B1 and B2 are the cases of the closing-flow round; run each with both students. This repository does not
record their steps.

| # | Who | Do | Expect | Result |
| --- | --- | --- | --- | --- |
| 1 | Editor | Open the step's activity list | The certificate is offered as `customcert`, with its visibility | |
| 2 | S1 | Open the certificate step | The module's page in the overlay, without site chrome; the map is suspended | |
| 3 | S1 | Press the certificate button, delivery "inline" | The PDF with S1's own name; the overlay's button still closes | |
| 4 | S1 | Same with delivery "force download" | The file downloads; the page stays; the overlay closes with its button | |
| 5 | S1 | Close after 3 and after 4 | `activity-closed` once, `resume`, the map comes back where it was | |
| 6 | S1 | Phone: Android Chrome and iPhone Safari, both deliveries | The PDF is reachable; Back or the button returns to the map | |
| 7 | S1 | "Return to course" button, if the site shows it | The overlay closes by itself | |
| 8 | S2 | Open the certificate step | No overlay; `open-failed` with `forbidden`; the app says "not available yet" and does not offer "Continue" | |
| 9 | S2 | Console and course logs after 8 | No error, notice or log entry | |
| 10 | S1 | Report of issued certificates, before and after pressing the button | Issued only after pressing it | |
| 11 | S1, S2 | A2, B1, B2 | The certificate step is last; reachable only by the path that earns it | |
