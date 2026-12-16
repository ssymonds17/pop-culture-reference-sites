import { createApiResponse, logger } from "./utils"
import { requireAuth } from "./auth"
import { connectToDatabase, updateYearStats } from "./mongodb"
import { BadRequestError, parseIntParam } from "./bad-request"

const handlerImpl = async (event: any, _userId: string) => {
  const year = event.pathParameters?.year

  try {
    if (!year) {
      throw new Error("Year is missing")
    }

    const yearNumber = parseIntParam("year", year)

    await connectToDatabase()

    const updatedYearStats = await updateYearStats(yearNumber)

    return createApiResponse(200, {
      year: updatedYearStats.year,
      yearScore: updatedYearStats.yearScore,
      message: "Successfully updated year stats",
    })
  } catch (error) {
    if (error instanceof BadRequestError) {
      return createApiResponse(400, { message: error.message })
    }
    logger.error(`Error updating year stats: ${error}`)
    return createApiResponse(502, {
      message: "Could not update year stats",
    })
  }
}

const handler = requireAuth(handlerImpl)

export { handler }
