import { createApiResponse, logger } from "./utils"
import { connectToDatabase, getFilms } from "./mongodb"
import { BadRequestError, parseIntParam } from "./bad-request"

const handler = async (event: any) => {
  try {
    const filters: any = {}

    if (event.queryStringParameters) {
      const params = event.queryStringParameters

      if (params.watched !== undefined) {
        filters.watched = params.watched === "true"
      }
      if (params.minRating) {
        filters.minRating = parseIntParam("minRating", params.minRating)
      }
      if (params.maxRating) {
        filters.maxRating = parseIntParam("maxRating", params.maxRating)
      }
      if (params.year) {
        filters.year = parseIntParam("year", params.year)
      }
      if (params.yearStart) {
        filters.yearStart = parseIntParam("yearStart", params.yearStart)
      }
      if (params.yearEnd) {
        filters.yearEnd = parseIntParam("yearEnd", params.yearEnd)
      }
      if (params.genres) {
        // Comma-separated; a film matches if it has any of them
        filters.genres = params.genres.split(',').map((g: string) => g.trim())
      }
      if (params.directorId) {
        filters.directorId = params.directorId
      }
      if (params.owned !== undefined) {
        filters.owned = params.owned === "true"
      }
      if (params.hasReview !== undefined) {
        filters.hasReview = params.hasReview === "true"
      }
    }

    await connectToDatabase()

    const films = await getFilms(filters)

    return createApiResponse(200, {
      data: films,
      count: films.length,
    })
  } catch (error) {
    if (error instanceof BadRequestError) {
      return createApiResponse(400, { message: error.message })
    }
    logger.error(`Error getting films: ${error}`)
    return createApiResponse(502, {
      message: "Could not get films",
    })
  }
}

export { handler }
