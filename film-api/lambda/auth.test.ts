import { verifyToken } from "@clerk/backend"

jest.mock("@clerk/backend")

// The module reads the key when it loads, so it must be set before requiring it.
process.env.CLERK_SECRET_KEY = "test-secret"
const { verifyAuthToken, requireAuth } = require("./auth") as typeof import("./auth")

const mockVerifyToken = verifyToken as jest.Mock

describe("auth", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe("verifyAuthToken", () => {
    it("should return null without calling Clerk when there is no header", async () => {
      expect(await verifyAuthToken({ headers: {} })).toBeNull()
      expect(mockVerifyToken).not.toHaveBeenCalled()
    })

    it("should return null when the header has no Bearer prefix", async () => {
      expect(await verifyAuthToken({ headers: { Authorization: "Basic abc" } })).toBeNull()
      expect(mockVerifyToken).not.toHaveBeenCalled()
    })

    it("should return the user ID for a valid token, sent without the Bearer prefix", async () => {
      mockVerifyToken.mockResolvedValueOnce({ sub: "user1" })

      expect(await verifyAuthToken({ headers: { Authorization: "Bearer token1" } })).toBe("user1")
      expect(mockVerifyToken).toHaveBeenCalledWith("token1", { secretKey: "test-secret" })
    })

    it("should accept a lower-case authorization header", async () => {
      mockVerifyToken.mockResolvedValueOnce({ sub: "user1" })

      expect(await verifyAuthToken({ headers: { authorization: "Bearer token1" } })).toBe("user1")
      expect(mockVerifyToken).toHaveBeenCalledWith("token1", { secretKey: "test-secret" })
    })

    it("should return null when Clerk rejects the token", async () => {
      mockVerifyToken.mockRejectedValueOnce(new Error("expired"))

      expect(await verifyAuthToken({ headers: { Authorization: "Bearer token1" } })).toBeNull()
    })
  })

  describe("requireAuth", () => {
    it("should return 401 without calling the handler when there is no user", async () => {
      const handler = jest.fn()

      const response = await requireAuth(handler)({ headers: {} })

      expect(handler).not.toHaveBeenCalled()
      expect(response).toEqual({
        statusCode: 401,
        body: JSON.stringify({ message: "Unauthorized - valid authentication required" }),
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      })
    })

    it("should call the handler with the event and the user ID and return its result", async () => {
      mockVerifyToken.mockResolvedValueOnce({ sub: "user1" })
      const handler = jest.fn().mockResolvedValue({ statusCode: 200 })
      const event = { headers: { Authorization: "Bearer token1" } }

      const response = await requireAuth(handler)(event)

      expect(handler).toHaveBeenCalledWith(event, "user1")
      expect(response).toEqual({ statusCode: 200 })
    })
  })

  it("should throw on import when CLERK_SECRET_KEY is not set", () => {
    const key = process.env.CLERK_SECRET_KEY
    delete process.env.CLERK_SECRET_KEY

    try {
      jest.isolateModules(() => {
        expect(() => require("./auth")).toThrow("CLERK_SECRET_KEY environment variable is required")
      })
    } finally {
      process.env.CLERK_SECRET_KEY = key
    }
  })
})
