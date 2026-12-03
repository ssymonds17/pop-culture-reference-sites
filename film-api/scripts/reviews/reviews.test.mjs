import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { hasReview, normaliseReview, parseArgs, readBackError } from "./reviews.mjs"

describe("parseArgs", () => {
  it("parses list and get", () => {
    assert.deepEqual(parseArgs(["list"]), { command: "list" })
    assert.deepEqual(parseArgs(["get", "abc"]), { command: "get", id: "abc" })
  })

  it("parses write with and without --dry-run", () => {
    assert.deepEqual(parseArgs(["write", "abc", "r.md"]), { command: "write", id: "abc", file: "r.md", dryRun: false })
    assert.deepEqual(parseArgs(["write", "abc", "r.md", "--dry-run"]), {
      command: "write",
      id: "abc",
      file: "r.md",
      dryRun: true,
    })
  })

  it("rejects unknown commands and wrong arguments", () => {
    for (const argv of [[], ["delete"], ["list", "x"], ["get"], ["write", "abc"], ["write", "abc", "r.md", "--force"]]) {
      assert.throws(() => parseArgs(argv), /Usage/)
    }
  })
})

describe("normaliseReview", () => {
  it("trims the text and trailing spaces on each line, and converts CRLF", () => {
    assert.equal(normaliseReview("\n- One  \r\n- Two\t\n\n"), "- One\n- Two")
  })

  it("keeps leading spaces inside the text", () => {
    assert.equal(normaliseReview("- One\n  - Two"), "- One\n  - Two")
  })
})

describe("hasReview", () => {
  it("is false for a missing, null, empty or blank review", () => {
    for (const review of [undefined, null, "", "  \n"]) assert.equal(hasReview(review), false)
  })

  it("is true for any text", () => {
    assert.equal(hasReview("- Good"), true)
  })
})

describe("readBackError", () => {
  it("is null when the saved review matches exactly", () => {
    assert.equal(readBackError("- A\n- B", "- A\n- B"), null)
  })

  it("shows the saved text when it differs", () => {
    assert.match(readBackError("- A\n- B", "- A"), /Saved:\n- A$/)
  })

  it("says when nothing was saved", () => {
    assert.match(readBackError("- A", undefined), /\(no review\)/)
  })
})
