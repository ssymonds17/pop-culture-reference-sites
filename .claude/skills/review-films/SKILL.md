---
name: review-films
description: Use when asked to review watched films that have no review on the film site (e.g. "/review-films", "review my unreviewed films"). Lists the films, interviews the user about the one they pick, drafts a bullet review in their voice and posts it through the API after approval. Not for editing an existing review or changing a rating.
---

# Review films

Interviews the user about watched films with no review and posts the reviews they approve. Every step calls `scripts/reviews/review-films.mjs`; run it from `film-api/` in the repository root with `--env-file=.env`. Never read or print `.env`.

## 1. Start

Make the session folder:

```
mktemp -d "${TMPDIR:-/tmp}/review-films-XXXX"
```

Delete it (`rm -rf <dir>`) whenever the session ends, for any reason.

## 2. Pick a film

```
node --env-file=.env scripts/reviews/review-films.mjs list
```

It prints JSON. Run it again each time you show the list; never reuse an earlier list. If `list` or `get` fails, report the error as printed and end the session. Show the films as a numbered list (`1. Title (year), rated N`), then `0. End the session`.

- No films: say every watched film has a review and end the session.
- The user picks `0`: end the session.

Wait for the user to pick a film. If they pick another film at any point before approval, drop the current one without writing; it stays in the list for the next session.

## 3. Get the film

```
node --env-file=.env scripts/reviews/review-films.mjs get <film id>
```

Use it only to get names (directors, actors, characters) and details right. Never add plot summary, trivia or judgements the user did not give.

## 4. Interview

Show the film's title, year and rating. The rating is for reference only: it does not shape the review.

Ask one question at a time and wait for each answer:

1. **Overall take**: your gut reaction in a line or two.
2. **Story**: what about the story, ending or plot worked or didn't, including any holes.
3. **People**: which performances or characters stood out, good or bad.
4. **Craft and tone**: anything about the direction, visuals, music, pacing or humour.
5. **Context**: a comparison worth making (director, star, franchise, original), or anything about when or how you watched it.
6. **Verdict**: how you'd sum it up, and whether you'd rewatch or recommend it.
7. **Anything else to add?** Optional.

Skip a question that doesn't fit the film. When an answer is thin, ask at most one follow-up on it.

## 5. Draft

Write the review from the user's answers only:

- Every line is a `- ` bullet with one point. The first bullet is the overall take and the last is the verdict.
- Single newlines between bullets. No headings, no prose, no blank lines.
- First person, in the user's casual British English voice. Keep their words and phrases where you can.
- Roughly 130–250 words: shorter when they said little, longer when they said a lot. Never pad.

Show the full draft. The user can:

- Give corrections: apply them and show the full new draft.
- Paste in text: use it exactly as written and show the full new draft.
- Approve it clearly ("yes", "post it", "approved"). Anything less clear is not approval: ask.

## 6. Write

Write the approved draft, exactly as shown, to `<dir>/<film id>.md`, then:

```
node --env-file=.env scripts/reviews/review-films.mjs write <film id> <dir>/<film id>.md
```

It cleans up the whitespace (line endings, trailing spaces, blank lines at each end), refuses a film that already has a review, sends `PATCH /film/{id}` with the review, and fetches the film again to check what was saved.

- Success: say so and go back to step 2.
- "Refused: … already has a review": the film got a review elsewhere. Tell the user and go back to step 2.
- "No active Clerk session": ask the user to sign in on the film site, then run the same write again. Keep the draft file until then.
- "The saved review differs": show what was saved, as printed, and end the session.
- Any other error: report it as printed and end the session.
