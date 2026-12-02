# Reviews

`review-films.mjs` holds the steps of the `review-films` Claude Code skill ([`.claude/skills/review-films/`](../../../.claude/skills/review-films/SKILL.md)), which interviews you about watched films with no review and posts the reviews you approve. Run it from `film-api/` with `--env-file=.env`:

- `list`: watched films with no review.
- `get <film id>`: the film's details, directors and cast.
- `write <film id> <review file> [--dry-run]`: saves the review and checks the saved text. It refuses a film that already has a review. `--dry-run` prints the payload without a write.

`write` mints a token from your active Clerk session, so sign in on the site first. `reviews.mjs` holds the shared logic, and `reviews.test.mjs` tests it (`node --test scripts/reviews/reviews.test.mjs`).
