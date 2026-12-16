import assert from "node:assert/strict"
import { existsSync, readdirSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

// Dummy values for the variables that the stack gives the Lambdas; some bundles read them on load.
Object.assign(process.env, {
  MONGODB_URI: "mongodb://smoke.invalid/film",
  TMDB_API_KEY: "smoke-dummy",
  CLERK_SECRET_KEY: "smoke-dummy",
  OMDB_API_KEY: "smoke-dummy",
})

const require = createRequire(import.meta.url)
const appsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "build", "apps")
const bundles = existsSync(appsDir)
  ? readdirSync(appsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  : []

describe("Lambda bundles", () => {
  it("finds bundles in build/apps (run npm run build:all first)", () => {
    assert.ok(bundles.length > 0, `No bundles in ${appsDir}`)
  })

  for (const name of bundles) {
    it(`${name} exports a handler function`, () => {
      const bundle = require(join(appsDir, name, "index.js"))
      assert.equal(typeof bundle.handler, "function")
    })
  }
})
