# Guess why invitations

An invite opens why.html with a topic in the URL fragment. The page loads a static catalog and runs without Firebase, analytics or accounts. Each recipient chooses their own action and motive, guesses the sender's, then sees the exact reply before choosing to copy or share it. The page never sends a message automatically. Replies are compared by the people in their conversation. Shared links contain no player ID, guess, or answer.

The source of the curated situations is lib/features/perspective/round.dart in the Flutter repository. From that checkout run the command below with the repositories side by side. Preserve topic IDs for published links.

```sh
dart tool/export_situations.dart > ../perspectiveWebsite/js/situations.json
```

Run `node tests/flows/guess-why.cjs` in the site checkout with Playwright and Chromium. Release why.html, js/why.js and js/situations.json before sending invitations from the app. The organizations landing page links to the printable table card.

Managed locations use the operator and claim services described in docs/admin-organizations.md. They have separate membership, content and subscription paths from direct registrations. The new Guess why guest page has no access to either. Location managers cannot see a member's game choices or predictions.

## A first conversation at a table

Open `table.html` and select **Try it now** for a private two-tap round. **Print table card** produces one card with a QR code for `https://iperspective.app/why.html#today`. Each visit selects a public question using the device's local calendar day. Keep the catalog order in sync with the Flutter export. A phone invitation uses `why.html#table/habits` or another public topic ID so a second person gets the original question even across midnight.

Each person answers independently. Neither page pairs the devices or collects answers. Select **Compare face to face** to hide the result. Guess out loud, then each person can reveal their own answer. **Done** clears the picks. The alternative motive comes from the question writer, not a count of other people's answers.

Run `node tests/flows/table-question.cjs` with Playwright and Chromium. Deploy the updated game, catalog, table page and QR asset before distributing cards or releasing the app. Test the printed code on two phones and confirm both show the same prompt. Try one phone invitation as well.

For a first venue trial, observe whether people can start without instruction and whether the follow-up leads to a conversation. Count only voluntary comparisons and conversations, without recording names or answers.
