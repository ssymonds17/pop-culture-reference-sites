# Film API

Backend API for the Film Ratings Application. Built with AWS Lambda, API Gateway, and MongoDB.

## Architecture

- **Backend**: AWS Lambda + API Gateway
- **Database**: MongoDB
- **Infrastructure**: AWS CDK
- **Runtime**: Node.js 24
- **Auth**: Clerk session tokens on the endpoints that change data
- **Film data**: The Movie Database (TMDb)

## Project Structure

```
film-api/
├── bin/              # CDK app entry point
├── lib/              # CDK infrastructure code
│   └── constructs/   # Reusable CDK constructs
├── lambda/           # Lambda function handlers (one per endpoint) and their tests
│   ├── mongodb/      # MongoDB models and services
│   │   ├── models/   # Mongoose schemas
│   │   └── services/ # Business logic
│   └── utils/        # Utility functions
├── scripts/          # Deploy guard and one-off data backfill scripts
├── bruno/            # Bruno request collection (see bruno/README.md)
└── build/            # Compiled Lambda functions
```

## Setup

### Prerequisites

Before deploying, ensure you have:

1. **Node.js** at the version that the root `.nvmrc` sets (`nvm use`)
2. **AWS CLI installed and configured**:
```bash
# Check if AWS CLI is installed
aws --version

# Configure AWS credentials (if not already done)
aws configure
```

3. **A MongoDB connection string**
4. **A TMDb API key**
5. **The Clerk secret key** for the film app
6. **AWS account permissions** for Lambda, API Gateway, IAM roles and CloudFormation

### Environment Variables

Create a `.env` file in `film-api/`:

```
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/
TMDB_API_KEY=your-tmdb-api-key
CLERK_SECRET_KEY=your-clerk-secret-key
OMDB_API_KEY=your-omdb-api-key
```

The CDK stack refuses to synth if any of the four is missing. It passes the first three to every Lambda, and `OMDB_API_KEY` only to the TMDb person films Lambda. Get an OMDb key from [omdbapi.com](https://www.omdbapi.com/).

### Deployment Steps

The one stack is production. Deploy only from `main`, after the merge.

1. Merge the PR after its checks pass.

2. In the main checkout, update `main`:
```bash
git switch main
git pull --ff-only
```

3. In `film-api/`, deploy:
```bash
npm run deploy
```

4. Note the API Gateway URL from the deployment output (e.g., `https://xxxxxxxxxx.execute-api.region.amazonaws.com/prod/`)

`npm run deploy` runs the guard `scripts/deploy.mjs`. The guard runs `git fetch origin` first. It stops if the branch is not `main`, if the repo has changes, or if `HEAD` is not `origin/main`. If all checks pass, it runs `npm ci`, `npm run build:all`, `npm run synth-vars` and `npm run deploy:unguarded`. It stops when a step fails.

The guard runs `deploy:unguarded` as its last step. Do not run `deploy:unguarded` yourself.

### Rollback

1. Open a revert PR for the bad change.
2. Merge it after its checks pass.
3. Run `npm run deploy` from `main`, as in the Deployment Steps.

## API Endpoints

Endpoints marked **Auth** need a Clerk session token in an `Authorization: Bearer <token>` header and return 401 without one.

### Films

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `POST` | `/film` | Auth | Create a film from a TMDb ID (or from full film data) |
| `GET` | `/films` | | List films, with filters (up to 500) |
| `GET` | `/film/{id}` | | Get a single film with its cast, production companies and collection |
| `PATCH` | `/film/{id}` | Auth | Update a film's rating, owned status, review or cast tiers |
| `DELETE` | `/film/{id}` | Auth | Delete a film |
| `GET` | `/genres` | | List all genres |
| `GET` | `/random` | | Random owned films, with filters |

Film lists leave out `cast`, `productionCompanies` and `tmdbCollection` to keep responses small. Only `GET /film/{id}` returns them.

### Directors and Actors

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/directors` | | Directors ranked by a stat (up to 200; the average-rating ranking needs 2+ rated films) |
| `GET` | `/director/{tmdbPersonId}` | | A director with their films |
| `GET` | `/actors` | | Actors ranked by a stat (up to 200, only actors with films; the average-rating ranking needs 2+ rated films) |
| `GET` | `/actor/{tmdbPersonId}` | | An actor with the films they are credited in, each with the actor's highest cast tier, left out when untiered |

### Statistics

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/stats` | | Overall statistics |
| `GET` | `/years` | | Statistics for every year |
| `GET` | `/year/{year}` | | Statistics for one year |
| `PUT` | `/year/{year}/stats` | Auth | Recalculate one year's statistics |

### Top Films

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/top-films` | | The ranked list of films rated 8 to 10 |
| `PUT` | `/top-films` | Auth | Save a new ranking |

### Search

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| `GET` | `/search` | | Search films, directors and actors in the database |
| `GET` | `/search/tmdb` | | Search TMDb for films to add |
| `GET` | `/tmdb/{tmdbId}` | | Preview a film's TMDb details without saving it |
| `GET` | `/tmdb/person/{tmdbPersonId}?kind=actor\|director` | Auth | A person's released films outside the collection, with IMDb ratings from OMDb, leaving out films with fewer than 1,000 IMDb votes or no IMDb data |

The person films lookups run newest first within a 20-second budget (`LOOKUP_BUDGET_MS`), so a very large filmography can lose its oldest films. A film in your collection where the actor is billed below the stored cast (`MAX_CAST`) appears in neither `/actor/{tmdbPersonId}` nor `/tmdb/person/{tmdbPersonId}`.

## Keeping Stats in Step

Director, actor, year and top-film data is recalculated automatically when a film is created, is sent a rating update or is deleted. Actor stats are also recalculated when a film's cast tiers change. The scripts below cover data that predates a feature, or drift.

Actors earn a share of each film's points by cast tier (`TIER_POINTS` in `lambda/mongodb/services/actors.ts`):

| Tier | Share |
| ---- | ----- |
| `lead` | 1.0 |
| `major` | 0.7 |
| `supporting` | 0.4 |
| `minor` | 0.2 |

A tier reflects how much of the story belongs to the character, not billing or fame, and a film can have any number of leads. An actor with several roles in a film takes their highest tier. Untiered cast score as `supporting` but show no tier. An actor's `averageRating` is their average points per film (`totalPoints / seenFilms`), so a seen film rated 5 or lower counts as 0. A director's `averageRating` is their average rating. Tier a newly watched film's cast with the `tier-film` Claude Code skill ([`.claude/skills/tier-film/`](../.claude/skills/tier-film/SKILL.md)), and adjust a single tier in the film detail modal; [`scripts/cast-tiers/`](scripts/cast-tiers/README.md) tiered the existing collection.

## Scripts

Run from `film-api/` with `.env` in place. Each supports `--dry-run` and is safe to run again. The scripts that connect to MongoDB print the database host and skip records that are already up to date.

- **`scripts/backfill-tmdb-credits.mjs`**: Fetches cast, production companies and collection from TMDb for films that have never had them, then recalculates every actor's stats. Run it after a change to `TIER_POINTS` or to the actor average formula, to apply the change to stored stats. With `--extend`, it also tops up stored casts shorter than `MAX_CAST` (`lambda/tmdb-cast.ts`) after the cap is raised, appending only so stored tiers are kept; run `backfill-person-imdb-ids.mjs` afterwards for the new actors. Films TMDb credits fewer people for are fetched again on each `--extend` run. Also accepts `--limit=N` for a spot check, applied to each phase. Needs `TMDB_API_KEY`.
- **`scripts/backfill-film-search-titles.mjs`**: Sets each film's accent-folded `searchTitle` from its title.
- **`scripts/trim-film-cast.mjs`**: One-off that trims every film's cast to the top 15 by billing order and deletes actors left in no film. Run `backfill-tmdb-credits.mjs` straight after it to recalculate actor stats.
- **`scripts/backfill-person-imdb-ids.mjs`**: Fetches the IMDb person ID from TMDb for every actor and director never looked up, saving null when TMDb has none. New films look these up when they're created, so this covers people added before that and any lookup that failed. Also accepts `--limit=N` (per collection). Needs `TMDB_API_KEY`.
- **`scripts/cast-tiers/unset-lead.mjs`**: One-off that removes the `cast[].lead` flag that cast tiers replaced.
- **`scripts/backfill-director-photos.mjs`**: Fetches a TMDb profile photo for every director without one. Also accepts `--limit=N`. Needs `TMDB_API_KEY`.
- **`scripts/recalculate-year-stats.mjs`**: Recalculates the stats of every year through `PUT /year/{year}/stats`. Run it after a change to the year score formula. You must be signed in on the site.

```bash
node --env-file=.env scripts/backfill-tmdb-credits.mjs --dry-run --limit=5
node --env-file=.env scripts/backfill-film-search-titles.mjs --dry-run
```

Review watched films that have no review with the `review-films` Claude Code skill ([`.claude/skills/review-films/`](../.claude/skills/review-films/SKILL.md)), which uses [`scripts/reviews/`](scripts/reviews/README.md) through the API.

## Development

Run tests:

```bash
npm test               # Lambda tests (Jest)
npm run test:int       # Lambda integration tests against an in-memory MongoDB
npm run test:scripts   # script tests (node --test)
npm run test:bundles   # load each Lambda bundle; run npm run build:all first
```

`npm ci` runs the `mongodb-memory-server` install script, which downloads a MongoDB binary of about 80–106 MB to `node_modules/.cache/mongodb-memory-server`. If the script does not run, the first `npm run test:int` downloads it to `~/.cache/mongodb-binaries`.
To change the MongoDB version, change `config.mongodbMemoryServer.version` in `package.json` and the cache key in [`../.github/workflows/ci.yml`](../.github/workflows/ci.yml).

Type-check:

```bash
npx tsc --noEmit -p .
```

Build a single Lambda:

```bash
npm run build:create-film
```

## MongoDB Models

- **Film**: Ratings, ownership and review, plus TMDb metadata: directors, cast (top 15 credited, in billing order), production companies, collection, and an accent-folded `searchTitle`
- **Director**: TMDb person with their photo, films and aggregated statistics
- **Actor**: TMDb person with their photo and aggregated statistics. Their films are found through `Film.cast`
- **YearStats**: Pre-computed year statistics with weighted scoring
- **TopFilms**: The user's ranked order of films rated 8 to 10
