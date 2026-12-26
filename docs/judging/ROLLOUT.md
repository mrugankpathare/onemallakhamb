# Digital judging: rehearsal, release and rollback


## 1. Rehearse on this computer (no live data)
From `tests/`: `npm ci`, then `npm run test:unit`, `npm run test:rules` and `npm run test:browser`. All use made-up people on the local emulators.

## 2. Release (in this order)
1. Export or back up the live Firestore data. Note the commit that is live on `main`.
2. In the Firebase console, compare the live rules with `firestore.rules` on `main`. If they differ, stop and sort that out first.
3. Deploy rules and indexes. The live site keeps working with them, because they only add to what it already uses.
   `firebase deploy --only firestore:rules,firestore:indexes --project mallakkhamb`
   If the CLI offers to delete live indexes that are not in `firestore.indexes.json`, answer No.
4. Wait until every index shows "Enabled" in the console. Until then the judge home stays empty.
5. Merge `judging` into `main`. GitHub Pages publishes it.
6. Open one old competition and check that its scores and ranks are the same as before.

## 3. Rehearse live, with an unpublished test competition
1. Create "TEST judging" with "Publish immediately" off and "Digital judging" on. Add three made-up athletes.
2. Five people register as judges on their own phones. The organiser sets the panel under "Judges".
3. Mark all three athletes. On one phone, turn on flight mode before pressing Submit, then turn it off.
4. Try one change request, one replaced judge and one score entered by hand.
5. Archive the test competition. Its marks stay, because marks can't be deleted. Archived competitions are left out of the statistics.

## 4. First real event
Use it for one category first. Keep paper slips. If phones or the network fail, the organiser opens the athlete and uses "Enter this score by hand".

## 5. Rollback
- **One competition:** enter the remaining scores by hand. Confirmed scores stay as they are.
- **The site:** revert the merge on `main`. Scores already confirmed stay readable, because the final scores are stored in the same form. The old site can't show the marks behind them. Do this between events: on the old site, the organiser would have to score a digital competition with the old form.
- **The rules:** only if they cause a problem, deploy the `firestore.rules` from the commit noted in step 1. The marks stay stored but nobody can open them until the new rules are back.

## What the rules cannot guarantee without Cloud Functions
- The app works out the score on the Superior's phone and writes it. The rules check who writes and when, that only that one score of that one athlete changed, and that it is between 0 and 10. They can't check that the number matches the marks. The marks stay on record, so any score can be worked out again.
- Flags are written by the same phones. The app works them out again whenever someone opens a score, so a missing one still shows.
- The public competition document holds the final score, main points, time and penalties for the big screen, and the tie-break value, because every visitor's browser works out the ranks. The site never shows the tie-break value, but someone who reads the raw data can find it. With 3 judges it is the Superior's mark, and with 4 or 5 it lets them work that mark out.
- Scores saved by the older site still have their marks in the public document until someone next saves a score or athlete in that competition.

Cloud Functions would close the first two. They need the Firebase Blaze plan, which bills by use and needs a payment card.
