# Map coordinates plan

Updated 28 December 2026.

## What went wrong

Public boards had no pins because the places on them had no saved coordinates.

1. Catalogue imports look up coordinates with Google Places. When that lookup fails, the experience is still saved without coordinates. The local `GOOGLE_PLACES_API_KEY` is restricted to websites, so server-side lookups with it are refused.
2. Seeding an editorial collection copied the city but not the coordinates.
3. A stopgap looked places up while the board page loaded. That made some boards take 15 to 30 seconds.

## What is in place now

- Editorial collection seeding copies latitude, longitude, country and address from each experience.
- The board page only reads saved coordinates. It fills gaps from the linked published experience and never geocodes during a page load.
- `scripts/backfill-coordinates.ts` fills missing coordinates from OpenStreetMap. It writes a review file first and only saves when you apply it. It never overwrites existing coordinates.

```bash
npx tsx --env-file=.env.local scripts/backfill-coordinates.ts --boards --out /tmp/coords.json
# Check /tmp/coords.json. Fix or remove any wrong rows. Rows marked "area" are town centres.
npx tsx --env-file=.env.local scripts/backfill-coordinates.ts --apply /tmp/coords.json
```

Leave out `--boards` to cover the whole catalogue.

The 28 December backfill covered the 90 experiences on editorial boards and all 113 board places. Fourteen of those are approximate town or venue-area pins, mostly for town-wide festivals. The remaining catalogue experiences outside those boards still need the same pass.

## Next steps

1. **Fix the server key.** Give `GOOGLE_PLACES_API_KEY` a server-side key restricted to the Places API, with no website restriction, in local and Vercel environments.
2. **Make failed lookups visible.** Show a warning in the import screen with the number of rows saved without coordinates.
3. **Record how precise each pin is.** Add a `coords_precision` field (`place`, `area`, `manual`). Content readiness should only accept `place` or `manual`, except for events that cover a whole town.
4. **Keep linked places in sync.** When an experience's coordinates change, update the editorial board places linked to it. When a saved item is linked to an experience and has no coordinates, copy them across.
5. **Check boards before approval.** In moderation, show how many places on a board have no pin, and offer to fill them before approving.
6. **Run a small daily catch-up.** Add a cron job that looks up a batch of experiences missing coordinates and queues the results for review.
7. **Respect provider terms.** Google limits how long its coordinates can be stored. Keep the Google place ID and prefer OpenStreetMap or manually checked coordinates for long-term storage, with OpenStreetMap attribution on maps.
