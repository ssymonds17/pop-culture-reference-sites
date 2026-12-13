# Music project rework: MusicBrainz import, song tiers, album ratings

**Status (09-10-2026):** planned, nothing built. The next step is Phase 0 on `main`. Resolve the open item at the end first.

**Scoring revised (23-11-2026):** song tiers and computed album scores replace liked songs, Gold/Silver ratings and Top Albums. See [Scoring](#scoring).

**Scoring revised (13-12-2026):** an album rating and an artist score (album part + song part) replace song points, the album score and the album bonus. See [Scoring](#scoring).

## Context

Adding music is fully manual today. Values are copied from Rate Your Music into hand-typed Artist/Album/Song modals. There is no edit or delete, stored stats can drift, and there are auth and sorting bugs. The film project shows the better pattern: import from an external catalogue by ID (`film-api/lambda/search-tmdb.ts`, `create-film.ts`, `film/src/components/Modal/AddFilmModal.tsx`).

Goal: rework `music` + `music-api` around **MusicBrainz**:
- import an album with all its tracks
- give songs a **tier** (– / B / A / S); scores count tiered songs only
- flag albums **listened in full**, which unlocks their album rating.

There is only production (no dev environment), so v2 is built **alongside** v1 and v1 is never modified until a cut-over you can roll back.

## Decisions (09-10-2026, scoring revised 13-12-2026)

| Topic | Decision |
|---|---|
| Approach | Refactor the existing code on a `music-v2` branch. Same stack (CDK, Lambda, Mongo, Next.js on Vercel, Clerk) |
| Data | New `music_v2` database rebuilt from `music` by a repeatable script. `music` is read-only until it's retired |
| Data source | MusicBrainz (no key; `User-Agent` with a contact; at most 1 request per second; retry on `503`, which is frequent) |
| Add flow | Search artist → browse albums → import album with **all** songs (tier –) |
| Song tiers | `tier` on Song: – / B / A / S, worth 0 / 1 / 2 / 4. All existing songs become B and are re-tiered by hand |
| Track length | Stored on Song from MusicBrainz `track.length` (ms). Optional. Sets the track weight and the album length in the album rating. A track with no length counts as a full track of 4 minutes |
| Listened in full | Boolean on Album. Unlocks the album rating and the album's share of the album part. Existing GOLD/SILVER = true, the rest false. Unticking it makes its tiered songs loose songs again |
| Scoring | Album rating, and an artist score of an album part and a song part. See [Scoring](#scoring) |
| Removed | Gold/Silver ratings, the rule tying them to listened in full, and Top Albums (the sorted Albums page replaces it) |
| Stats | Computed at read time with aggregation. No stored artist stats and no `YearStats` |
| Names | MusicBrainz: canonical name on Artist; release/track **artist credit** as printed on Album/Song `artistDisplayName`. `artists[]` links every credited artist |
| Singles | A song on any album is an album song. Album-less songs are only non-album singles, linked to their artists |
| Cover art | Built from the album's `musicBrainzId` at display time (Cover Art Archive). Nothing stored |
| Genres | MusicBrainz curated `genres`, top few stored on the album, filterable |
| Pages | Songs → tiered songs list. Home → small dashboard |
| Manual entry | Keep a manual "add song" as a fallback. Retire manual add artist and add album |

## Scoring

Revised 13-12-2026. There are two numbers: an **album rating** for the Albums page and an **artist score** for the Artists page. No album or song gets a weight from its position in a list.

### Album rating

```
tier weight   = – 0, B 1, A 2, S 4
song points   = sum of the tier weights of the album's tracks
track weight  = min(1, track length ÷ 120 s)               (a track with no length = 1)
average       = total song points ÷ total track weight, over all listened-in-full albums
density       = (song points + 5 × average) ÷ (sum of track weights + 5)
length credit = min(1, album minutes ÷ 30)                 (a track with no length = 4 minutes)
album rating  = min(density, 4) × length credit ÷ 4 × 100   (listened-in-full albums only)
```

- The 5 imaginary tracks at the average pull an album with few tracks towards the average. Thus a 4-track album cannot be first because of only 4 tier choices.
- The length credit lowers a release shorter than 30 minutes. Thus an EP cannot be first on the Albums page.
- The length of a track, not its tier, sets how much the track counts. Thus a new tier can only increase the rating. A 0:40 skit counts as 0.33 of a track, and a 1:15 song counts as 0.63.
- A double album gets no extra credit. Its unrated tracks lower its density.
- The average is calculated at read time, so all ratings move a little when tiers change.
- The Albums page shows the rating with one decimal, and the rank. 100 means S songs only. With about 0.54 points per track, the average album rates 13.5 and the best albums rate near 45.

Examples with an average of 0.54. "Old score" is the formula of 23-11-2026.

| Album (listened in full) | Tiers | Old score | Album rating |
|---|---|---|---|
| 10 tracks, 40 min | 4 S, 4 A, 1 B, 1 – | 250.0 | 46.2 |
| 10 tracks, 40 min | 1 S, 2 A, 4 B, 3 – | 120.0 | 24.5 |
| 10 tracks, 40 min | 3 B, 7 – | 30.0 | 9.5 |
| 4 tracks, 44 min | 3 S, 1 A | 200.0 | 46.4 |
| 20 tracks, 62 min, 6 skits of 0:40 | 6 S, 5 A, 2 B, 7 – (6 of them skits) | 257.1 | 46.1 |
| 24 tracks, 85 min | 6 S, 8 A, 6 B, 4 – | 191.7 | 42.0 |
| 6 tracks, 23 min | 4 S, 2 A | 285.7 | 39.6 |
| 3 tracks, 11 min | 2 S, 1 A | 142.9 | 14.6 |

### Artist score

```
bar          = rating of the average album = average ÷ 4 × 100
album part   = for each listened-in-full album:
               max(0, rating before length credit − bar) × length credit, added
loose songs  = singles + tiered songs on albums not listened in full, best first,
               in groups of 10; each group = (song points + 5 × average) ÷ (10 + 5) ÷ 4 × 100,
               with no length credit, and adds to the album part by the same rule
song part    = 0.5 × number of tiered songs (B, A or S), singles included
artist score = album part + song part
```

- Each album counts at its own value. An album at or below the bar adds 0 to the album part. It never subtracts. Thus many average albums cannot add up to a high score.
- The length credit applies after the bar. Thus an 18-minute EP counts as 0.6 of an album in the artist score.
- Each tiered song adds 0.5 to the song part, whatever its tier and wherever it is. This gives credit to an artist with many liked songs on average albums.
- A double album is one album in the album part.
- The song part counts as soon as a tier is saved. An album adds to the album part only when it is listened in full. Until then, its tiered songs are loose songs.
- Year scores use the same formulas: albums under the album's year, songs under their own year.
- The artist page shows the album part and the song part as two values. The layout is still to be decided.

Examples with an average of 0.54 (bar 13.5):

| Artist | Body of work | Album part | Song part | Artist score |
|---|---|---|---|---|
| Deep and strong | 8 albums of 11 tracks, each 2 S, 3 A, 3 B | 138.3 | 32.0 | 170.3 |
| Three classics | 3 albums of 10 tracks with 12 S in total, 2 singles | 84.7 | 13.0 | 97.7 |
| Prolific, patchy | 14 albums of 12 tracks, each 2 A, 4 B | 31.3 | 42.0 | 73.3 |
| EP-heavy | 5 EPs of 18 minutes, each 2 S, 1 A, 1 B | 62.3 | 10.0 | 72.3 |
| Singles act | 25 singles: 5 S, 10 A, 10 B | 57.0 | 12.5 | 69.5 |
| One masterpiece | 1 album with 6 S and 2 A, 1 album with 2 B | 37.7 | 5.0 | 42.7 |

### Values to tune on real data

The 5 imaginary tracks, full credit from 30 minutes, the bar at the average album and 0.5 for each tiered song are first choices. After the migration:
- Calculate the real average and the spread of the album ratings.
- Rank 12 to 15 albums and 10 to 15 artists by hand first. Then tune the values until the calculated order is near your order.
- Check if loose songs make singles too strong. The database keeps only liked singles, so a group of 10 singles has no weak tracks.

### Still to decide

- Which release types the Albums page shows. A possible rule: studio albums by default, EPs as a filter, and no rating for compilations and live albums. Otherwise a compilation ranks high and its songs count a second time.
- Whether `Song.musicBrainzId` stores the recording ID, not the track ID. Only the recording ID lets the import link a compilation track to a song that already exists.

## Phase 0: on `main`, against v1 (each change is safe on its own)
- **Owner-only writes:** `lambda/auth.ts` `requireAuth` checks `payload.sub === OWNER_USER_ID` (env var). Today any Clerk account can write.
- **Remove the two unauthenticated, unused endpoints:** `PUT /album/{id}/totalsongs` and `PUT /year/{year}/stats` (lambdas, routes, build scripts, Bruno).
- **Search fixes:** `lambda/search.ts` gets `await connectToDatabase()`, and the frontend wraps search strings in `encodeURIComponent`.
- **Years page:** the "Year" column sorts by year (`music/src/app/years/page.tsx`).
- **Make v1 configurable**, with no change in behaviour:
  - `lambda/mongodb/client.ts`: `dbName` comes from `DB_NAME` (default `music`).
  - `bin/music-api.ts` + `lib/api-stack.ts`: a stage suffix for the stack name and every hard-coded `functionName`, so `MusicApiStack-v2` can't collide with v1.
  - `music/src/constants.ts`: `API_URL` comes from `NEXT_PUBLIC_API_URL`. It is already in `.env.local` but unused.

Then branch `music-v2` from `main`.

## Phase 1: model and read-time stats (branch)
- **Models:**
  - `Song`: add `tier`, `lengthMs` and `musicBrainzId`.
  - `Album`: add `listenedInFull`, `genres` and `musicBrainzId`; drop `rating`.
  - `Artist`: add `musicBrainzId`; drop the stored stat fields.
  - Delete the `YearStats` and `TopAlbums` models.
  - Indexes: sparse unique on `musicBrainzId`; `songs {tier, artists}` and `{tier, year}`.
- **Scoring:** rewrite `lambda/utils/score.ts` with the [Scoring](#scoring) rules (track weight, average, album rating, album part, loose-song groups, song part).
- **Services:** replace `updateArtistStats` / `updateYearStats` with aggregations reusing the scoring helpers, plus one aggregation for the average. Remove all cascade calls, the Top Albums service and the unused `syncTopAlbumsWithGoldRatings`.
- **Retire:** `update-album-rating.ts`, `get-top-albums.ts` and `update-top-albums.ts` (lambdas, routes in `lib/api-stack.ts`, build scripts, Bruno).
- **Write lambdas:** retire `create-album.ts` and `create-artist.ts`. `create-song.ts` stays as the fallback, with `tier: B`. Delete `scripts/recompute-artist-stats.mjs`.

## Phase 2: MusicBrainz integration (branch)
- **`lambda/utils/musicbrainz.ts`:** a client using `MUSICBRAINZ_CONTACT`, with three helpers:
  - `buildArtistDisplayName(artistCredit)`
  - `pickCanonicalRelease(releases)`: earliest official release, preferring Digital or CD
  - `topGenres`.
- **Public endpoints:**
  - `GET /musicbrainz/artists?query=`
  - `GET /musicbrainz/artists/{mbid}/albums`: Album/EP release groups, with secondary types and `existsInDb`.
- **`POST /album/import { releaseGroupId }`** (owner only), following `create-film.ts`:
  - Artists: found by `musicBrainzId`, or created.
  - Album: found by `musicBrainzId`, or created, with genres, `totalSongs` and the credit string.
  - Tracks: created with tier – and `lengthMs` from `track.length`. **Album-less songs by a credited artist that match a track are attached and keep their tier.**
  - Returns `409` if nothing new was added.

## Phase 3: edit, delete, tiers and lists (branch, owner-only writes)
- `PATCH /album/{id}/tiers` `{ [songId]: tier }`: saves every tier change on an album in one request.
- `PATCH /song/{id}` `{ tier?, displayTitle? }`: used for singles, saved immediately.
- `PATCH /album/{id}` `{ listenedInFull?, displayTitle?, artistDisplayName?, year? }`
- `PATCH /artist/{id}` `{ displayName? }`
- `DELETE /album/{id}` (deletes its songs) and `DELETE /song/{id}`
- `normalizeForSearch` is re-applied whenever a display value changes.
- `GET /songs?rated=true` (paginated) and `GET /dashboard`.

## Phase 4: frontend (branch)
- **Import modal** (`components/Modal/ImportAlbumModal.tsx`, modelled on `AddFilmModal`): artist search → albums with covers, year, type and "in collection" → import → album page.
- **Album page:**
  - cover and genres
  - full tracklist with a – / B / A / S selector per track
  - album rating recalculated as tiers are clicked, saved with one Update button
  - a confirm prompt when leaving with unsaved tier changes
  - listened-in-full toggle (unlocks the album rating and the album part)
  - edit and delete.
- **Artist page:** album part and song part as two values, computed at read time; album covers; tiered songs only.
- **Artists page:** loads on visit, paginates, hides artists with a score of 0 by default.
- **Albums page:** covers; a sortable album rating column with the rank ("–" when not listened in full, sorted last); filters for listened in full and genre.
- **Songs page:** tiered songs, paginated, with links; singles' tier selector saves immediately.
- **Home page:** dashboard.
- **Navbar:** "Import album" + "Add song". Remove the Top Albums link and page (`app/top-albums/`). Retire the add-artist and add-album modals and the `Table/Blocks/` quick-add.
- **Tidy-up:** remove or use `DeleteIcon`; fix the `marginitems-center` typo; remove the `console.log`s in `Table/Years.tsx`; move the render-time `router.replace` calls into effects.

## Phase 5: data migration into `music_v2` (branch, scripts in `music-api/scripts/`)

Rules:
- Every existing album is kept.
- Every existing song is kept and becomes **tier B**.
- Tracks pulled in from MusicBrainz are **tier –**.
- An artist is kept only while it is linked to an album or song.
- Top Albums is not migrated. Its ranking survives only in the final `mongodump` of `music`.

**`link-musicbrainz-propose.mjs`** (reads `music` only, writes `link-review.json`; MusicBrainz responses cached on disk). For each album:
- Search release groups by title + artist + year, and pick the canonical release.
- Map your songs to its tracks by normalised title.
- Map your artists to the credited artists by position + fuzzy name (Rate Your Music names differ).
- Write an entry with status `confident`, `uncertain` or `no-match`, plus unmatched songs and the number of tracks to be added.

For each album-less song, also check for a studio album by that artist that contains it. These become `hidden-album` entries.

**Review (you edit `link-review.json`):** for each entry you can
- accept or reject it (a rejected album migrates as it is, with no ID)
- swap the release group or release (e.g. a deluxe edition)
- map each unmatched song to a track or mark it as an extra
- for `hidden-album` entries, choose import album or keep as single.

An album with any unmatched tiered song stays held until resolved.

**`build-v2.mjs`** (repeatable; reads `music`, **empties and rebuilds `music_v2`**):
1. Copy artists, albums and songs, keeping the same `_id`s, so the review decisions still apply.
2. Set `tier: B` on every song, and `listenedInFull` from the rating. Drop `rating`.
3. Apply the accepted review entries from the cache:
   - set the IDs and take the MusicBrainz names and credits
   - set `totalSongs`, genres and each matched track's `lengthMs`
   - add the remaining tracks at tier – with their `lengthMs`
   - attach matching album-less songs (they keep their existing year).
4. Report artists with no album or song (deleted when run with `--prune-orphans`).
5. Print, for each artist and year, the v1 score next to the v2 score for review. They are expected to differ, because medals are replaced by the album part and added tracks change album ratings.

Anything you add on the v1 site during the build comes across on the next rebuild. Changes made only in v2, including tiers above B, are disposable until the cut-over.

## Environments and cut-over
- **v2 API:** `MusicApiStack-v2` with `DB_NAME=music_v2` and its own API Gateway URL.
- **Clerk during the build:** v2 uses the **development** secret key and **your development user ID** as `OWNER_USER_ID`. Clerk production keys are tied to the production domain, which is why `.env.local` uses development keys.
- **v2 site:** Vercel preview deployments of `music-v2`. Set the Preview environment variables (scoped to that branch) to the v2 API URL and the Clerk development keys. Local `next dev` works the same way.
- **Cut-over** (a short pause on adding music; reads never stop):
  1. Stop adding on v1.
  2. Final `build-v2.mjs --prune-orphans`, then smoke checks on the preview.
  3. Point the v2 stack at the Clerk production secret key and your production user ID.
  4. Merge `music-v2` → `main`. Set the Production `NEXT_PUBLIC_API_URL` to the v2 API. Vercel deploys.
  5. **Rollback:** revert the merge and restore the URL. `MusicApiStack` and `music` were never modified.
  6. After a settling period, take a final `mongodump` of `music`, then delete `MusicApiStack` and the `music` database.
- **Re-tiering:** songs above B are set by hand on the v2 site after the cut-over.

## Commits
- Small chunks with unit tests for new and changed code.
- Phase 0 on `main`.
- Phases 1–5 on `music-v2`.
- Phase 6 (docs: env vars `DB_NAME`, `OWNER_USER_ID`, `MUSICBRAINZ_CONTACT`; endpoints; scoring rules; migration and cut-over runbook; Bruno requests) on the branch before the merge.

## Verification
- **Unit tests** (run only on request):
  - scoring helpers: track weight (set by length, never by tier; no length = 1), average, imaginary tracks, length credit, album part (bar, length credit after the bar), loose-song groups, song part
  - a new tier never lowers an album rating or an artist score
  - aggregations vs the scoring helpers, including the album part only for listened-in-full albums
  - import (new artist, existing album by ID, album-less song attached with its tier, `lengthMs` stored, 409)
  - batch tier update, single tier update, edit and delete
  - MusicBrainz helpers
  - owner-only auth
  - review-entry application.
- **`build-v2.mjs`:** counts of albums and of songs at tier B or above equal v1's albums and songs. v1 and v2 scores are printed side by side for review.
- **Bruno against the v2 URL:** import a 10-track album; set two songs to B and one to S and see the song part rise by 1.5 with no album part from that album; mark it listened in full and see an album rating and an album part that match the scoring helpers.
- **Vercel preview:** import → tier → Update → listened in full → check the album rating, artist values and Albums page sort. Check the dashboard, the Songs page, covers and the genre filter.
- **After cut-over:** the production site loads and an owner write succeeds. A sign-in from another account cannot write.

## Open item
`MUSICBRAINZ_CONTACT`: a personal email or the repo URL, not a work address.
