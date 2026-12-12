# Owner dashboard: live check after pushing

Run this on https://iperspective.app/organizations-dashboard.html after the
`owner-dashboard` branch is pushed. About 5 minutes. Stripe is still the
sandbox, so nothing here charges a real card. If a step fails, note which
one; the old page is one `git revert` away.

1. Sign out, then sign in with your owner email and password.
2. Tap "Forgot your password?" with your email filled in: the "reset link is on its way" note shows.
3. Overview: the members number looks like what you had before; "Needs you" lists only things that are really waiting.
4. Open https://iperspective.app/organizations-dashboard.html#billing directly: Settings opens at Billing.
5. Billing: membership, card and receipts load (or "Not paid yet" if you never paid).
6. If the card form shows, the card field accepts typing (don't pay).
7. "Change card" opens Stripe's billing page. Come back with the back button.
8. The cancel panel shows if your membership is active. Don't cancel.
9. Members: approve one test request, if you have one, and see it leave the list.
10. Settings > Joining: switch approval to the other option and back.
11. Your page: tap Save details without changing anything: "Saved."
12. On your phone: the five sections are in a bar at the bottom.
