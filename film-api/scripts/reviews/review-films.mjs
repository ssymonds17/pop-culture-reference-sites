// Steps of the review-films skill (.claude/skills/review-films); run from film-api with --env-file=.env.
import { readFileSync } from "node:fs"
import { env, fetchJson, getFilm, mintToken, patchFilm } from "../api.mjs"
import { hasReview, normaliseReview, parseArgs, readBackError } from "./reviews.mjs"

const print = (value) => console.log(JSON.stringify(value, null, 2))

const list = async () => {
  const { data } = await fetchJson(`${env("FILM_API_URL")}/films?watched=true&hasReview=false`)
  print(data.map((film) => ({ id: film._id, title: film.title, year: film.year, rating: film.rating })))
}

const get = async ({ id }) => {
  const film = await getFilm(id)
  print({
    id: film._id,
    title: film.title,
    year: film.year,
    rating: film.rating,
    genres: film.genres,
    directors: (film.directors ?? []).map((director) => director.displayName),
    cast: [...(film.cast ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((member) => ({ actor: member.actor.displayName, character: member.character })),
  })
}

const write = async ({ id, file, dryRun }) => {
  const review = normaliseReview(readFileSync(file, "utf8"))
  if (review === "") throw new Error(`${file} is empty`)
  const film = await getFilm(id)
  if (hasReview(film.review)) throw new Error(`Refused: ${film.title} already has a review`)

  if (dryRun) {
    console.log(`${film.title} (${film.year}): PATCH /film/${id}`)
    print({ review })
    return
  }

  await patchFilm(id, { review }, await mintToken())
  const error = readBackError(review, (await getFilm(id)).review)
  if (error) throw new Error(error)
  console.log(`Written and checked: the saved review for ${film.title} matches the approved one.`)
}

const commands = { list, get, write }
try {
  const args = parseArgs(process.argv.slice(2))
  await commands[args.command](args)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
