import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { findDeployProblem } from "./deploy.mjs"

const ready = { branch: "main", status: "", head: "abc123", originMain: "abc123" }

describe("findDeployProblem", () => {
  it("finds no problem on a clean main that is the same as origin/main", () => {
    assert.deepEqual(findDeployProblem(ready), [])
  })

  it("tells you to switch to main from a detached HEAD", () => {
    const problems = findDeployProblem({ ...ready, branch: "" })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /detached HEAD/)
    assert.match(problems[0], /git switch main/)
  })

  it("tells you to switch to main from a different branch", () => {
    const problems = findDeployProblem({ ...ready, branch: "FILM-29-guard-film-api-deploy" })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /FILM-29-guard-film-api-deploy/)
    assert.match(problems[0], /git switch main/)
  })

  it("tells you to commit or remove the changes when the tree is not clean", () => {
    const problems = findDeployProblem({ ...ready, status: "?? notes.txt" })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /\?\? notes\.txt/)
    assert.match(problems[0], /commit or remove the changes/i)
  })

  it("tells you to pull when HEAD is not the same as origin/main", () => {
    const problems = findDeployProblem({ ...ready, head: "def456" })
    assert.equal(problems.length, 1)
    assert.match(problems[0], /def456/)
    assert.match(problems[0], /abc123/)
    assert.match(problems[0], /git pull --ff-only/)
  })

  it("gives all the problems at the same time", () => {
    const problems = findDeployProblem({ branch: "", status: " M film-api/README.md", head: "def456", originMain: "abc123" })
    assert.equal(problems.length, 3)
    assert.match(problems[0], /git switch main/)
    assert.match(problems[1], /commit or remove the changes/i)
    assert.match(problems[2], /git pull --ff-only/)
  })
})
