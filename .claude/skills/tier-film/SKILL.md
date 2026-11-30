---
name: tier-film
description: Use when asked to tier the cast of one film on the film site (e.g. "/tier-film Heat 1995", "tier the cast of Alien"). Runs the cast-tiers research agent and three Sonnet judges on that film, walks the user through disputes and a dry run, and writes the approved tiers through the API. Not for re-judging the whole collection, which is the batch pipeline in film-api/scripts/cast-tiers/.
argument-hint: <title> <year>
---

# Tier a film's cast

Runs the cast-tiers research agent and three judges (`film-api/scripts/cast-tiers/`) on one film and writes the tiers the user approves. Every step below calls `scripts/cast-tiers/single-film.mjs`; run it from `film-api/` in the repository root, with `--env-file=.env` where shown. Never read or print `.env`.

Input: a title and a year. If the year is missing, ask for it before anything else.

## 1. Pick the film

```
node --env-file=.env scripts/cast-tiers/single-film.mjs find "<title>" <year>
```

It prints JSON. Show each film as title, year, director(s), whether it is watched, and the cast as `billing. actor as character`.

- One film: show it and wait for the user to confirm.
- Several: label them a, b, c… and wait for the user to pick one.
- None: say so and stop.

If `yearMatched` is false, no film matched that year and the list holds the title-only matches, without cast. Say so and let the user pick one, then run `find` again with its year to show the cast. If there are more than ten, show the first ten and ask for a more specific title instead.

## 2. Prepare

Make the temporary folder, then write the cast and the workflow arguments into it:

```
mktemp -d "${TMPDIR:-/tmp}/tier-film-XXXX"
node --env-file=.env scripts/cast-tiers/single-film.mjs prepare <film id> <dir>
```

From here on, delete the folder (`rm -rf <dir>`) whenever the run ends: after the write, when the user declines it, when there is nothing to change, or when a step fails.

## 3. Run the panel

Read the `workflow-args.json` that `prepare` printed and call the Workflow tool with `scriptPath` set to `film-api/scripts/cast-tiers/classify.workflow.mjs` and `args` set to that file's JSON, unchanged. One research agent runs, then three Sonnet judges. Tell the user it has started and wait for it to finish.

If the result lists the film under `failed` or `partial`, report it and stop.

## 4. Combine

```
node scripts/cast-tiers/single-film.mjs combine <dir>
```

If it fails, show the problems and stop: re-running the skill is the retry. Otherwise show its output to the user as it is. It contains the table and the disputes, with each judge's tier, confidence and reason, and strong flags marked. It also writes `approved.json` (actor TMDb id → tier) holding each actor's middle tier.

## 5. Strong flags

Ask about each strong flag in turn, naming the actor and their judges' answers: "Suggested supporting. Accept, or give a tier?" Tiers are `lead`, `major`, `supporting` and `minor`. Put any override into `approved.json`, which is keyed by actor TMDb id; `film.json` maps each cast member to theirs. Disputed rows without a strong flag keep their middle tier without a question.

## 6. Dry run

```
node --env-file=.env scripts/cast-tiers/single-film.mjs write <dir> --dry-run
```

If it says there are no changes, tell the user and clean up. Otherwise show the changes and ask whether to write them. The user can still change any row, by billing number or actor name (`3 major`, `Lenya major`, or several separated by commas). Repeat each change back with the actor's name, update `approved.json` as in step 5, and run the dry run again. Write only after a clear yes.

## 7. Write

```
node --env-file=.env scripts/cast-tiers/single-film.mjs write <dir>
```

It mints a token from the user's active Clerk session, sends one `PATCH /film/{id}` with every cast member's tier (which recalculates the actors' stats), and fetches the film again to check what was stored.

- "No active Clerk session": ask the user to sign in on the film site, then run this step again. Keep the folder until then.
- A mismatch after the write: report it as printed. Don't retry.

Then clean up.
