# Changelog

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
