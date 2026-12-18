# Guess why invitations

An invite opens why.html with a topic in the URL fragment. The page loads a static catalog and runs without Firebase, analytics or accounts. Each recipient chooses their own action and motive, guesses the sender's, then sees the exact reply before choosing to copy or share it. The page never sends a message automatically. Replies are compared by the people in their conversation. Shared links contain no player ID, guess, or answer.

The source of the curated situations is lib/features/perspective/round.dart in the Flutter repository. From that checkout run the command below with the repositories side by side. Preserve topic IDs for published links.

```sh
dart tool/export_situations.dart > ../perspectiveWebsite/js/situations.json
```

Run `node tests/flows/guess-why.cjs` in the site checkout with Playwright and Chromium. Release why.html, js/why.js and js/situations.json before sending invitations from the app. The organizations landing page links to the habits example.

Managed locations use the operator and claim services described in docs/admin-organizations.md. They have separate membership, content and subscription paths from direct registrations. The new Guess why guest page has no access to either. Location managers cannot see a member's game choices or predictions.
