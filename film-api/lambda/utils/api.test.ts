import { createApiResponse } from "./api"

describe("createApiResponse", () => {
  it("should return the given status code", () => {
    expect(createApiResponse(404).statusCode).toBe(404)
  })

  it("should give an object body as a JSON string", () => {
    const body = { message: "Film not found", count: 0 }

    expect(createApiResponse(200, body).body).toBe(JSON.stringify(body))
  })

  it("should give an array body as a JSON string", () => {
    const body = [{ id: 1 }, { id: 2 }]

    expect(createApiResponse(200, body).body).toBe(JSON.stringify(body))
  })

  it("should give an undefined body when the call has no body", () => {
    expect(createApiResponse(204).body).toBeUndefined()
  })

  it("should set the JSON content type and the CORS headers", () => {
    expect(createApiResponse(200).headers).toEqual({
      "Content-Type": "application/json",
      "Access-Control-Allow-Methods": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Origin": "*",
    })
  })
})
