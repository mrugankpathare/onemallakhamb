# Changelog

## Custom championships and club invitations (version `20270104a`)
Deploy the rules first, then the site right after. No new indexes.

- **Scorebook, team championship**: when you create a scorebook you say how many players a team may have and how many of their scores count, such as best 5 of 6. A full team takes no more players in that age group. Enter the others as "TEAM B".
- **Custom team championships**, in scorebooks and in normal competitions, replace the fixed overall championship. The organiser makes as many as needed. Each has a name and the age groups that count: all boys, the boys and girls of one age group, everything, or any mix. It adds up each club's best team in every chosen group, and is on the results page and in the PDF. They can be changed later: in "Edit details", or for a scorebook in "Teams & groups".
- Competitions that already use the old overall championship keep their result until the organiser changes a championship there.
- **Scorebook, age groups**: the Federation boys and girls tick boxes are gone from the create form. It starts with one age group of your own. Existing scorebooks keep their settings, and championships can be changed under "Championships, ranking & details".
- **Invitations**: in Registration Settings, an organiser picks clubs and sends them an invitation. Their coaches see it on the home page and on "My club", and answer "Enter team" or "Not going". The organiser sees who is invited, entered or not going, and can withdraw or invite again. The site sends no emails. The registration link works as before.
- A player's history now counts the same number of team scores as the results page.

Found by playing whole competitions as every role:
- **Team championship after the finals**: the results page counted the finals once Competition 2 was declared, while the PDF counted Competition 1. Every page now counts Competition 1, and the all-round final has its own table. Edited ranks belong to the all-round final once it is declared.
- **Equal teams**: the history and the big screen break or share places the same way as the results page.
- **A corrected Competition 1 score** after a final was declared: the organiser is now offered "declare again". Before, the final kept the old score.
- **Invitational**: the "Declare Best Player Finals" button is gone. It did nothing, because locking a category already sends its best to that final.
- **Invitational, team championships**: a player who does pole and rope takes one place in the team, with both scores added together. Each score used to take a place of its own. Competitions still on the old overall championship keep their result.
- **Changing entries**: in Registration Settings the organiser chooses whether clubs can change an entry they have sent: until the cutoff date, at any time, or not at all. New entries after the cutoff still arrive, marked as late.
- **Invitations** follow the competition live. If the organiser deletes a club's entry, its invitation opens again.
- **A player typing an ID** no longer loses it when a new score comes in somewhere.

## Security and reliability pass (version `20270103a`)
Deploy the rules first, then the site right after. Pages that are already open must be reloaded. No new indexes.

After deploying, the admin should do two things:
- Open **Teams**. New clubs show "Confirm club" there. Until then players can't send that club a date of birth, and it can't approve results. Clubs that already exist count as confirmed.
- Run **Clean up old data** once. It also takes emails out of older public competitions.

What people will notice:
- **A coach who is added to a club has to press "Join" once.** This also applies to coaches who were added before. Head coaches notice nothing.
- **Judges**: changing name, club, district or state removes the Verified badge. A competition that was hidden is not opened any more.
- **Superior Judge**: "Confirm score" is refused if the time or a mark changed after the page was drawn. A replaced Superior can no longer change scores they had confirmed. Only the admin can.
- **Team statistics**: a club can leave out a competition that isn't its own.
- **Link requests**: the admin sees whose account is asking. A result with another person's email address can't be approved.

Behind the screens:
- Text that anyone typed is cleaned wherever it is read, and can no longer run as code or stop a page. Banners are only pictures stored in the document.
- Scorers and judges can write scores only. Totals are worked out again by every page and by the PDF.
- A player ID's mark holds the account that made it, so it can't be copied to take over another athlete's results.
- Two people saving at the same time no longer lose each other's changes.
- Pages keep up on a slow connection: live updates restart after an error, a submitted slip never looks unsent, team statistics fill in when the competitions arrive late, and a redraw keeps what is being typed.
- Tailwind is a built stylesheet, `vendor/tailwind.css`. The site no longer runs a script from cdn.tailwindcss.com. After changing classes: `npm run build:css` in `tests/`. `npm run test:unit` fails while it is out of date.
- **Tests**: `npm run test:unit`, `test:rules` and `test:browser`.

## Competition modes, Old Code of Points, scorebook tools, team statistics (version `20270102a`)
Deploy the rules first, then the site. No new indexes.

- **Three modes**: Federation (New Code of Points), Invitational, and Federation (Old Code of Points, for School Games). Older competitions keep working as they were saved.
- **Old Code judging** (`competitionSettings.code: 'old'`, copied to panels and scores): difficulty 3.40, combination 1.60, execution 5.00, no originality, with its own pole and rope lists. The rules check every part. It has no hanging list, so digital judging is refused when hanging is ticked.
- **Invitational Competition 3** (optional): locking Competition 1 opens a final on that apparatus, and the final decides the places.
- **Scorebook**: custom age groups with their own apparatus, edit details, manage scorers, results PDF and archive. A scorer sees and fills only their own groups.
- **Team statistics** for coaches: gap from the average, medals, set times and time penalties, by competition, age group, apparatus and athlete. Public results only, never the judges' marks.
- **Home page**: current national events first, then the visitor's state with their district ahead, then the rest.
- The club medal table is gone. The organiser and owner line has a new look. The contact address and the creator page are updated.

## Results as a PDF (version `20270101a`)
- **Results PDF** replaces the two CSV downloads. The organiser takes one category, or all of them in one file, each on its own page. It has places, scores, team championships and finals, marked "Final result" or "Provisional". Marathi and Hindi names print correctly.
- The judges' marks are added only if the organiser ticks the box; that copy says so on every page. Dates of birth, emails, the tolerance check and the Base Score are never in it.
- The PDF is made on the organiser's device with jsPDF and its AutoTable add-on (MIT licence, in `vendor/`), loaded only when needed.
- Competition titles no longer lose the bottoms of letters like g and y.

## Sign-up on a slow connection (version `20261231a`)
- A late "no profile yet" answer no longer wipes a profile that was just saved, which showed "Your profile was not saved" by mistake.
- A new player's ID is made once and offered to the club they chose, also when answers arrive late or out of order.

## A better voice for the timer (version `20261230a`)
- The timer picks the best English voice on the scorer's phone, not the first one. The scorer can listen and choose another; the phone remembers it.
- If a voice that needs the internet fails, the phone's own voice makes the call.

## Scorer's voice timer, and what players see (branch `private-rosters`, version `20261229a`)
- **Timer for the scorer**, on the scorer's page and in the manual score form. "Get ready" and "Start please" call the athlete by name. "Start timer" counts up, says "One minute over" at 1:00 and "Time up" at 1:30, and goes on until the scorer stops it. The time is filled in and the scorer saves it. It runs on the scorer's phone only and survives a refresh.
- **Players see the final score, the time and the time penalty.** My performance no longer shows main points or other points lost, and never difficulty, combination, execution or originality.

## Private dates of birth in clubs (branch `private-rosters`, version `20261229a`)
Deploy the rules, then the site straight after. A page left open from before must be reloaded before it can change a roster. No new indexes.

- **A club's public part keeps names only.** Dates of birth and emails of its athletes move to `users/{club}/private/roster`. Only the club's coaches and the admin can read it.
- **Requests to join** are now one private document per player, `users/{club}/requests/{uid}`, read by that player, the club's coaches and the admin.
- **A player listed by email** still finds their club. `users/{club}/members/{email}` can be opened only by the owner of that email.
- **The rules refuse** the old `roster` and `pendingRequests` lists from everyone but the admin, so an old page can't put a date of birth back.
- **Older clubs move by themselves** when a coach opens the site. "Clean up old data" moves all of them at once, after a backup, and checks that every athlete is still there.
- **Requests to link a result** no longer hold the player's date of birth, because every signed-in person can read them.

## Clubs run by coaches, player IDs, performance, medal table (branch `player-ids-stats`, version `20261227a`)
Deploy the rules before the site. No new indexes.

- **A club is a page run by its coaches, not a login.** New accounts are Player or Coach. A coach types the club's name: if it is already here they ask to join, if not they create it and become its head coach. Close spellings are offered first. The club's document id is its name, so it can't be created twice.
- **Head coach.** Adds and removes coaches by email, answers requests to join, and can hand the role to another coach. The club page always lists who has access. The admin can name a new head coach under Teams.
- **Every coach** can add, correct and remove athletes, see player IDs, approve players, send entries, open an entry another coach sent, and create invitational competitions. A coach can run several clubs and switch between them.
- **Existing club logins** keep working with the same email, as the head coach. No roster, ID or result moves.
- **Clubs set up in advance by the admin** wait for their coach. They no longer turn that person's account into a club.
- **IDs are always automatic.** An athlete added by a coach gets one, and a player who signs up first gets their own. The coach types that ID (or approves the player's request) and the account is linked to the club. If the club had already given the athlete an ID, both belong to the one account. A player who chooses a new club can be linked there with the same ID. Older, shorter IDs are replaced the next time the player opens their record; the old one stays linked.
- **Fixed:** saving a player profile marked the player as approved by their club before any coach had said yes, and the next sign-in then showed them as removed. They now stay "pending" until a coach answers.
- **Player IDs.** Every athlete on a club's roster gets an ID (`OM-MA-PUN-X7K9QP`), kept in `player_ids`. Only the club's coaches, the admin and the player who claimed it can read it. Rosters and competitions carry `pid`, a random mark that links but can't be claimed.
- **Claiming.** A player types the ID at sign-up or later in My Record. The rules compare first name, last name and date of birth with the player's own profile. Each ID can be claimed once. A failed try never says which part was wrong.
- **Linking.** Results link by `pid`. Older results link by name, gender and club, and only when one person could be meant.
- **My performance** in My Record: each score against its category's average and range, what the latest score is worth at other competitions, set times against 1:30, points lost, and competitions the player can enter.
- **Club medal table.** Gold, Silver and Bronze are named, the counting is explained, and a club opens to list every medal.
- **Clean up old data** (admin menu). Moves judges' marks and dates of birth out of older public competitions to `private/scores` and `private/dobs`. It lists what it will move, downloads a backup and checks that no score or place changes.
- **My Record and My Club** open on the record; the profile form is below it.
- **Fixed.** Saving a player profile no longer shows "club link was not updated" when nothing is wrong.
- **Tests.** `player-tools.test.mjs`, `player-rules.test.mjs`, and `OM_PART=5 npm run test:browser`.

## Digital judging (branch `judging`, version `20261226a`)
Rules, indexes and site change together. Release steps: `docs/judging/ROLLOUT.md`.

- **Header.** The byline under the logo is gone on every page.
- **Judges.** Anyone signed in can add a judge profile beside their player, coach or club profile. Phone and certificate number are readable by that judge and the admin only. The admin gives the Verified badge and names Judge Supervisors on the roles screen.
- **Digital judging is off by default** (`competitionSettings.judgingMode: 'judges'`). It is a tick box on "New competition" and in "Edit details", fixed once a score exists.
- **Panels** of 3, 4 or 5 per category, or per apparatus. J1 is the Superior. Comp 2 and Comp 3 start as copies of Comp 1. A replacement counts only for athletes that judge has not marked.
- **Slip, change requests, confirm.** Judges mark on their phones. A draft survives a refresh, and a mark sends itself when the phone is back online. The score is public only after the Superior confirms. First marks can't be edited or deleted by anyone.
- **Flags and statistics.** Flags: Superior, organiser, admin, supervisors. Statistics: admin and supervisors. The rules refuse everyone else.
- **Manual competitions.** The score form warns when the Superior is outside the tolerance limit. The organiser and admin also see the Base Score there and under "Score details". There is a new "4 judges" format.
- **One scoring rule for manual and digital.** With 5 judges the score is now the average of the middle two of J2 to J5. The Superior (J1) is left out. Ties use the Base Score, (Superior + average) / 2. Before, manual scoring averaged the middle three of all five. Scores already saved keep their value until someone saves them again or changes the category's judge format. The form now names the seats J1 / Superior and J2 to J5.
- **The public never sees the judges' marks.** They moved out of the public competition document to `private/scores`. Results show the final score. The big screen shows the final score large, with main points, time and penalty smaller below it. Older competitions keep their marks in the public document until someone next saves a score or athlete there.
- **Phones.** No sideways scrolling from 320px up. The header fits every phone, so "Sign in" stays on one line. Scoring and admin tables become cards on small screens. Pop-ups fit the screen. `OM_PART=4 npm run test:browser` checks the site at eight widths for scrolling, cut-off content, two-line buttons and overlapping text.
- **Admin Unlock** on a Comp 2, Comp 3 or Best Player card keeps it in its own stage. Before, it went back to Comp 1 scoring.
- **Best Player finals** need 1 A, 6 B and 2 C, like Comp 2 and Comp 3.
- **CSV.** The detailed export has the columns J1_Superior, J2, J3, J4 and J5. Before, it had J1 to J4 and Superior.
- **Tests.** `npm run test:unit`, `test:rules` and, in a browser at 375px, `test:browser`.

## Phase 4 — polish (2026-12-23, version `20261223a`, site pushed 2026-12-23)
No rules changes. Released together with Phases 2 and 3.

- **4.1 Category titles** no longer repeat the age group: "OPEN Open / Men / Pole" shows as "OPEN / Men / Pole" (`groupTitle()` in `accounts.js`). Display only: stored category names, scorer assignments and results keep the original name.
- **4.2 Owner on the dashboard** is the account's name and email instead of its id. Admin only.
- **4.3 CSV exports.** Both have a Rank column (same ranking and shared places as the results page, manual ranks included) and are sorted by category and rank. "Detailed" adds each judge's score, superior, time, time penalty and penalty per apparatus. Unscored athletes have a blank rank. Marathi names open correctly in Excel, and a name starting with "=" can't run as a formula. As before, exports cover Comp 1 only.
- **4.4 Unpublished competitions** show "This competition isn't published yet" to everyone except the organiser, its scorers and the admin. It opens by itself once published. The registration link still works. Share and big-screen links need the competition to be published. This is a page-level check only: the rules still allow reading a competition by its exact id, which the registration page needs.
- **4.5 Profile.** Association account types are no longer in the list, except the assigned one on an association official's own profile.
- **4.6 Phone header.** The poster sits above the title.
- **4.7 Tailwind CDN: not replaced.** Many class names are put together while the page runs, so a built file could silently miss some. Left for a separate change.

### Also fixed, found while testing
- **Organiser's saves silently dropped (also in the live version).** When an organiser added an athlete to their own club, the club roster changed, the page forgot they were the organiser, and that save and every later one in the tab was lost without a message until a refresh.
- Two quick page changes could leave two pages showing at once.
- Two leftover UTC dates (upcoming entries, age check on the registration form) now use the viewer's own date.

### Tests
- `npm run test:rules`: 77/77. `npm run test:unit`: 8/8.
- Browser, against the local emulators with test data: guest, unrelated club, scorer, organiser, admin, district official and new account. Both CSVs with ties, 3 and 5 judges and manual ranks. Scoring, rejected scores and penalties, and locking as a scorer. No sideways scroll at 375px.
- Not repeated in this phase: Delete forever and registration import (tested in Phase 3, code unchanged).
- Podiums: no ranking code changed, so no podium changes.

## Phase 3 — broken flows (2026-12-22, version `20261222a`, site pushed 2026-12-23)
No rules changes. Sits on top of Phase 2, so the two are released together.

- **3.1 Delete forever** now deletes instead of opening the competition. The card ignored which button was pressed; it now reacts only to clicks outside its buttons. Restore and Feature had the same fault.
- **3.2 Delete → Archive** on the dashboard and the home-page bin icon. Archiving now returns to the home page and shows an error if it fails.
- **3.3 Setup form.** An end date before the start date is blocked. An incomplete category row (no age limit, or no apparatus) is outlined and named, and nothing is created. A line above "Create Competition" says what is still missing. "Edit details" states that categories and mode can't be changed after creation.
- **3.4 Edit Format** is hidden once a category is locked, and comes back after an admin unlock.
- **3.5 All players** (admin) lists player accounts, club rosters, registrations and competition athletes, one row per person (same name and club; kept apart if dates of birth differ). Details and Delete appear only for player accounts.
- **3.6 Team dropdown** on the profile lists club accounts plus clubs seen in published competitions, squads A / B rolled into one club.
- **3.7 Sign-in.** Google always asks which account to use. The admin account opening a `?register=` link stays on the registration page instead of being sent to create a profile; a new club returns to it after saving its profile.
- **3.8 Address bar.** Leaving a competition for any other page (home, admin pages, profile, sign-in, sign-out, archive) drops `?c=`, and live updates no longer pull the user back. The browser's Back button still returns to the competition.
- **3.9 Dates** use the viewer's own clock (`todayStr()` in `hub.js`), not UTC, which was a day behind in India until 05:30.
- **3.10 Medal table, podiums and home-page counts** use published, non-archived competitions for everyone, admin included. The admin desk still counts unpublished ones.

### Also fixed, found while testing
- A competition with no athletes yet showed the categories and results of the competition opened before it (or none at all). It now shows its own.
- The first athlete added to an empty category was saved with a blank age group and gender. It now takes them from the category.
- "View results" on an upcoming competition follows the same check as clicking its card: organiser, scorers and admin only.
- The judge-format box no longer overflows its card.

### Tests
- `npm run test:rules`: 77/77. `npm run test:unit`: 8/8.
- Browser, against the local emulators with test data: each item above as guest, admin, new club and new player. Phone width: no sideways scroll on home, setup and dashboard. Guest on live data: home page loads. No console errors.
- Not tested: the real Google account chooser (the emulator has none).
- Podiums: no ranking code changed, so no podium changes.

## Phase 2 — security and data (2026-12-21, version `20261221b`, site pushed 2026-12-23)
Site pushed 2026-12-23; `firestore.rules` is a separate deploy that follows it (the site works with both the old and the new rules).

### 2.1 No self-promotion
- Rules: on their own profile a user may set `role` only to player, coach or team (or leave it unchanged). Only the admin sets other roles.
- Client: the district / state / national role and territory now come only from `admin_roles/{email}` (`applyOfficialRole`). This drives the official desk, official competition creation and registration on behalf of an area. A profile that claims an official role without an assignment goes back to choosing player, coach or club. The client no longer copies the role into the profile.

### 2.2 Tighter rules
- `registrations`: read only by the club that sent it (`submittedBy`), the competition's organiser and the admin. Create only as yourself. Delete by organiser or admin. The registration form's "edit my entry" query now filters on `submittedBy`.
- `pre_registered_teams`: admin only. A club may read and clear its own email's doc at first sign-in. The "Team email" box in Add Team is shown to the admin only.
- `link_requests`: decided only by the requester, the club concerned (its account name matches the team, or its B / C team) or the admin. Only `status`, `decidedBy` and `decidedAt` may change.
- `audit_logs`: create needs `userId` = your uid, an `action` and a numeric `timestamp`. Still append-only, admin-read.

### 2.3 Audit log
- One entry for each score save or edit, lock (Comp 1/2/3), admin unlock, rank edit, judge-format set and format reopen. Each entry records who (uid and email), when, the competition, the category, the athlete and before → after. Entries are written only after the save succeeds. The admin **Audit log** page lists them, newest first; older-format entries still show.

### 2.4 Orphaned registrations
- **Delete forever** now deletes the competition's registrations first, then its private config, then the competition.
- `tests/cleanup-orphan-registrations.mjs`: dry run by default; `--apply` writes a backup and then deletes. Dry run on 21 Dec, read-only: all 22 live registrations point at deleted competitions; none belong to the 5 existing ones. Applied 22 Dec after approval, through the Firebase tools rather than the script: all 22 deleted, backup in `rules-backups/` (not committed).

### 2.5 Athlete ids
- New athletes get `crypto.randomUUID()` ids. This covers Import entries, Add athlete and Add team. Existing numeric ids are untouched. Ids read back from the page (score, edit, delete, finalists, ranks) keep numbers as numbers and text as text, instead of `parseInt`.

### 2.6 Writes the rules always blocked
- Clubs no longer write player profiles or look players up by email. A player's own sign-in sets their club status from the club's lists: on the roster = approved; gone from roster and requests = rejected or removed. A roster entry with no email now matches by name.
- Players no longer write a club's roster. They may add or withdraw one join request in the club's `pendingRequests` (new narrow rule).
- Placeholder player profiles (Add athlete) and placeholder club accounts are created by the admin only. Organisers' athletes stay in the competition and are claimed later.
- Each of these paths now shows an error toast or message on failure instead of only logging it.

### Tests
- `npm run test:rules`: 77/77 (44 new: role escalation, registrations, pre-registration, link requests, audit, orphan delete, cross-account profile writes; guest, random, club, player, scorer, owner, official, admin). `npm run test:unit`: 8/8.
- Browser (local, guest, live data): lobby and a results page load with `?v=20261221b`, no console errors. Signed-in flows were not clicked through in a browser.

## Design refresh (2026-12-21, version `20261221a`)

- **New look, minimal in the manner of Apple's sites.** White header with a frosted blur, light-grey page, white cards, near-black text and hairline grey dividers. One blue (#0071e3) for links and buttons, and pill-shaped buttons. Near-black tiles are kept for the live card, big screen and scoring desk. Gold, silver and bronze appear only on medals. Dark mode follows the same system.
- **System font** (San Francisco on iPhone and Mac, Segoe UI on Windows, Roboto on Android) instead of Helvetica. No web-font download.
- **Phones: no sideways scrolling.**
  - Results and standings tables stack each row (rank | athlete with team underneath, plus Pole / Rope / Hanging when shown | score) instead of scrolling inside a box.
  - Less nested padding.
  - The competition banner sits above a full-width title.
  - The header fits on 320px screens.
  - The page can no longer be dragged sideways.
- Files: `style.css`, `site.js` (marks ranked tables for the stacked layout; no app logic), `index.html` (palette, fonts, radii), theme colour and version on every page. `app.js` is unchanged.

## Phase 1 deploy (2026-12-20 / 21): done
Stage-1 rules → client `d73baae` → migration (5 competitions; backup in `rules-backups/`, not committed) → final rules. All live.

## Phase 1 — competition-day fixes (2026-12-20, version `20261220a`, not yet deployed)

### Scoring
- **Assigned scorers can score again (1.1).** Scorers now get the scoring section, showing only the categories they are assigned. Owner-only controls stay hidden. Scorers can also open upcoming competitions from the lobby.
- **Ties use the tie-break (1.2).** One ranking function (`Accounts.rankRows`) now does all ranking: score, then tie-break (summed over the apparatus that count), else a shared place (1, 1, 3). It drives the results page, Comp 2/3 tables, team championship, overall championship, home podium, medal table, big screen, player records and Edit Ranks. Manual ranks re-rank the other athletes around them, and Edit Ranks now saves only the ranks the admin changed.
- **Invalid scores are rejected (1.3).** Judge and superior scores must be 0–10 with at most 2 decimals; penalties and time can't be negative. The modal shows an inline error and doesn't save. `calculateScores` also clamps values.
- **Saved total = shown total (1.4).** Totals are recalculated before every save and rounded to thousandths. (Before, the total was saved before it was recalculated, so it was one score behind; a first score saved as 0.)

### Security
- **Only owner, admin or an assigned scorer can change a competition (1.5).** Scorers may change only `allAthletes` and `competitionState`. Only the admin can change `ownerId`.
- **Clubs no longer write into competitions.** Registrations go only to `registrations`. The owner or admin uses **Import entries (n)** on the dashboard, which skips athletes already entered and remembers which registrations were imported.
- **Passcode and scorer emails are private (1.6).** They move to `competitions/{id}/private/config`, readable only by owner, admin and listed scorers.
- Player/club result linking that would need to write a competition now becomes a request the organiser or admin approves, with a clear message (it used to fail silently).

### Also fixed
- Organisers other than the admin couldn't create a competition (the duplicate-name query was refused by the list rule).

### Files
- `app.js`, `accounts.js`, `index.html` (version bump, modal error line, Import entries button, registration success text)
- `firestore.rules` (final), `firestore.stage1.rules` (temporary, deploy first), `firebase.json` (emulator ports), `firebase.stage1.json`
- `tests/` (rules tests, ranking tests, stage-1 tests, `migrate-private-config.mjs`), `.gitignore`

### Deploy order
1. Deploy `firestore.stage1.rules` (adds the private doc only).
2. Push the client.
3. `node tests/migrate-private-config.mjs` (dry run), then `--apply`.
4. Deploy `firestore.rules`.
