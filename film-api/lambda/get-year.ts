import { createApiResponse, logger } from "./utils"
import { connectToDatabase, getYearStats } from "./mongodb"
import { BadRequestError, parseIntParam } from "./bad-request"

const handler = async (event: any) => {
  const year = event.pathParameters?.year

  try {
    if (!year) {
      throw new Error("Year is missing")
    }

    const yearNumber = parseIntParam("year", year)

    await connectToDatabase()

    const yearStats = await getYearStats(yearNumber)

    if (!yearStats) {
      return createApiResponse(404, {
        message: "Year stats not found",
      })
    }

    return createApiResponse(200, { data: yearStats })
  } catch (error) {
    if (error instanceof BadRequestError) {
      return createApiResponse(400, { message: error.message })
    }
    logger.error(`Error getting year stats: ${error}`)
    return createApiResponse(502, {
      message: "Could not get year stats",
    })
  }
}

export { handler }
