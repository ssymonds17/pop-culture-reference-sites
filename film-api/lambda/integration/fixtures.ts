import Film, { FilmData } from "../mongodb/models/film"
import Director from "../mongodb/models/director"
import Actor from "../mongodb/models/actor"
import { normalizeForSearch } from "../utils"

let sequence = 0
const nextId = () => String(++sequence)

export const seedDirector = (overrides: Record<string, unknown> = {}) => {
  const displayName = (overrides.displayName as string) ?? `Director ${nextId()}`
  return Director.create({
    tmdbPersonId: nextId(),
    name: displayName.toLowerCase(),
    displayName,
    ...overrides,
  })
}

export const seedActor = (overrides: Record<string, unknown> = {}) => {
  const displayName = (overrides.displayName as string) ?? `Actor ${nextId()}`
  return Actor.create({
    tmdbPersonId: nextId(),
    name: normalizeForSearch(displayName),
    displayName,
    ...overrides,
  })
}

// Also adds the film to each director's films, as create-film does.
export const seedFilm = async (overrides: Partial<FilmData> = {}) => {
  const film = await Film.create({
    title: `Film ${nextId()}`,
    year: 2000,
    tmdbId: nextId(),
    genres: [],
    ...overrides,
  })
  await Director.updateMany(
    { _id: { $in: film.directors } },
    { $push: { films: film._id } },
  )
  return film
}

export const apiEvent = ({
  body,
  pathParameters,
  queryStringParameters,
}: {
  body?: unknown
  pathParameters?: Record<string, string>
  queryStringParameters?: Record<string, string>
} = {}) => ({
  body: body === undefined ? null : JSON.stringify(body),
  pathParameters: pathParameters ?? null,
  queryStringParameters: queryStringParameters ?? null,
})

export const parseBody = (response: { body?: string }) => JSON.parse(response.body ?? "null")
