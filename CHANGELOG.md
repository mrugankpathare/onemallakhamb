# Changelog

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
