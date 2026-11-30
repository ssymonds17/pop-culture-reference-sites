// Steps of the tier-film skill (.claude/skills/tier-film); run from film-api with --env-file=.env.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  approvedTierErrors,
  castMarkdown,
  castTiersBody,
  filmFromApi,
  finalTiers,
  formatChanges,
  formatReview,
  reviewRows,
  uniqueActorIds,
  validateJudgement,
} from "./tiers.mjs"

const JUDGE_COUNT = 3
const USAGE = `Usage (from film-api):
  node --env-file=.env scripts/cast-tiers/single-film.mjs find <title> <year>
  node --env-file=.env scripts/cast-tiers/single-film.mjs prepare <film id> <dir>
  node scripts/cast-tiers/single-film.mjs combine <dir>
  node --env-file=.env scripts/cast-tiers/single-film.mjs write <dir> [--dry-run]`

const here = dirname(fileURLToPath(import.meta.url))
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"))
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n")

const env = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set; run with --env-file=.env`)
  return value
}

const fetchJson = async (url, init = {}) => {
  const response = await fetch(url, init)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${url} returned ${response.status}: ${body.message ?? JSON.stringify(body)}`)
  }
  return body
}

const getFilm = async (id) => (await fetchJson(`${env("FILM_API_URL")}/film/${id}`)).data

const clerk = (path, init = {}) =>
  fetchJson(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env("CLERK_SECRET_KEY")}`, "Content-Type": "application/json" },
  })

// Clerk can only mint tokens for an existing session, so the user must be signed in on the site.
const mintToken = async () => {
  const users = await clerk("/users?limit=2")
  if (users.length !== 1) throw new Error(`Expected one Clerk user, found ${users.length}`)
  const sessions = await clerk(`/sessions?status=active&user_id=${users[0].id}`)
  if (sessions.length === 0) throw new Error("No active Clerk session: sign in on the site, then run write again")
  const latest = sessions.reduce((a, b) => (b.last_active_at > a.last_active_at ? b : a))
  const { jwt } = await clerk(`/sessions/${latest.id}/tokens`, { method: "POST", body: "{}" })
  return jwt
}

const find = async (title, year) => {
  if (!title || !year) throw new Error(USAGE)
  const query = new URLSearchParams({ searchString: title, itemType: "film" })
  const { data } = await fetchJson(`${env("FILM_API_URL")}/search?${query}`)
  const summary = (film) => ({
    id: film._id,
    title: film.title,
    year: film.year,
    watched: film.watched,
    directors: (film.directors ?? []).map((director) => director.displayName),
  })
  const sameYear = data.filter((film) => String(film.year) === year)
  // A loose title can match hundreds of films, so only same-year matches are fetched for their cast.
  if (sameYear.length === 0) {
    console.log(JSON.stringify({ yearMatched: false, films: data.map(summary) }, null, 2))
    return
  }
  const films = await Promise.all(sameYear.map((film) => getFilm(film._id)))
  const withCast = films.map((film) => ({
    ...summary(film),
    cast: filmFromApi(film).cast.map(({ billing, actor, character }) => ({ billing: billing + 1, actor, character })),
  }))
  console.log(JSON.stringify({ yearMatched: true, films: withCast }, null, 2))
}

const prepare = async (id, dirArg) => {
  if (!id || !dirArg) throw new Error(USAGE)
  const dir = resolve(dirArg)
  const film = filmFromApi(await getFilm(id))
  if (film.cast.length === 0) throw new Error(`${film.title} has no stored cast`)
  mkdirSync(join(dir, film.filmId), { recursive: true })
  writeFileSync(join(dir, film.filmId, "cast.md"), castMarkdown(film))
  writeJson(join(dir, "film.json"), film)
  const prompt = (name) => readFileSync(join(here, "prompts", `${name}.md`), "utf8")
  writeJson(join(dir, "workflow-args.json"), {
    baseDir: dir,
    research: prompt("research"),
    judge: prompt("judge"),
    films: [{ filmId: film.filmId, title: film.title, year: film.year }],
  })
  console.log(join(dir, "workflow-args.json"))
}

const combine = (dirArg) => {
  if (!dirArg) throw new Error(USAGE)
  const dir = resolve(dirArg)
  const film = readJson(join(dir, "film.json"))
  const castIds = uniqueActorIds(film.cast)
  const problems = []
  const judgements = []
  for (let n = 1; n <= JUDGE_COUNT; n++) {
    const file = join(dir, film.filmId, `judge-${n}.json`)
    if (!existsSync(file)) {
      problems.push(`judge-${n}.json is missing`)
      continue
    }
    try {
      const judgement = readJson(file)
      const errors = validateJudgement(judgement, castIds)
      if (errors.length > 0) problems.push(`judge-${n}.json: ${errors.join("; ")}`)
      else judgements.push(judgement)
    } catch (error) {
      problems.push(`judge-${n}.json is not valid JSON (${error.message})`)
    }
  }
  if (problems.length > 0) throw new Error(`Cannot combine ${film.title}:\n  ${problems.join("\n  ")}`)

  const results = finalTiers(castIds, judgements)
  writeJson(join(dir, "approved.json"), Object.fromEntries(results.map((result) => [result.tmdbId, result.tier])))
  console.log(formatReview(reviewRows(film.cast, results)))
}

const write = async (dirArg, flag) => {
  if (!dirArg || (flag && flag !== "--dry-run")) throw new Error(USAGE)
  const dir = resolve(dirArg)
  const { id } = readJson(join(dir, "film.json"))
  const approved = new Map(
    Object.entries(readJson(join(dir, "approved.json"))).map(([tmdbId, tier]) => [Number(tmdbId), tier]),
  )
  const film = filmFromApi(await getFilm(id))
  const errors = approvedTierErrors(film.cast, approved)
  if (errors.length > 0) throw new Error(`approved.json does not fit ${film.title}:\n  ${errors.join("\n  ")}`)

  const changes = formatChanges(film.cast, approved)
  if (changes.length === 0) {
    console.log(`No changes: every stored tier for ${film.title} already matches.`)
    return
  }
  console.log(`${film.title}: ${changes.length} cast tier change(s)\n${changes.join("\n")}`)
  if (flag === "--dry-run") return

  const token = await mintToken()
  await fetchJson(`${env("FILM_API_URL")}/film/${id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ castTiers: castTiersBody(film.cast, approved) }),
  })

  const stored = filmFromApi(await getFilm(id)).cast
  const castErrors = approvedTierErrors(stored, approved)
  if (castErrors.length > 0) {
    throw new Error(`Written, but the stored cast no longer fits the approved tiers:\n  ${castErrors.join("\n  ")}`)
  }
  const mismatches = formatChanges(stored, approved)
  if (mismatches.length > 0) {
    throw new Error(`Written, but the stored tiers differ from those approved (stored → approved):\n${mismatches.join("\n")}`)
  }
  console.log(`Written and checked: the stored tiers match the ${approved.size} approved.`)
}

const [command, ...args] = process.argv.slice(2)
const commands = { find, prepare, combine, write }
try {
  if (!commands[command]) throw new Error(USAGE)
  await commands[command](...args)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
