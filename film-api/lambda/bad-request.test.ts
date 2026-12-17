import { BadRequestError, parseIntParam } from "./bad-request"

describe("parseIntParam", () => {
  it("should return the number for a numeric value", () => {
    expect(parseIntParam("year", "2001")).toBe(2001)
  })

  it("should read the leading number of a value with trailing text, as parseInt does", () => {
    expect(parseIntParam("year", "2001abc")).toBe(2001)
  })

  it("should throw a BadRequestError that names the parameter for a value that is not a number", () => {
    const parse = () => parseIntParam("minRating", "abc")

    expect(parse).toThrow(BadRequestError)
    expect(parse).toThrow("minRating must be a number")
  })
})
