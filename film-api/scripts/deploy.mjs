// Run with `npm run deploy` from film-api. Uses Node built-ins only, because it runs before `npm ci`.
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const STEPS = [["ci"], ["run", "build:all"], ["run", "synth-vars"], ["run", "deploy:unguarded"]]

export const findDeployProblem = ({ branch, status, head, originMain }) => {
  const problems = []
  if (branch !== "main") {
    problems.push(`You are on ${branch || "a detached HEAD"}, not main. Run: git switch main`)
  }
  if (status !== "") {
    problems.push(`The repo has changes:\n${status}\nCommit or remove the changes.`)
  }
  if (head !== originMain) {
    problems.push(`HEAD (${head}) is not the same commit as origin/main (${originMain}). Run: git pull --ff-only`)
  }
  return problems
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trimEnd()

const main = () => {
  try {
    execFileSync("git", ["fetch", "origin"], { stdio: "inherit" })
  } catch {
    console.error("git fetch origin failed. The deploy did not start.")
    process.exit(1)
  }

  const problems = findDeployProblem({
    branch: git("branch", "--show-current"),
    status: git("status", "--porcelain"),
    head: git("rev-parse", "HEAD"),
    originMain: git("rev-parse", "origin/main"),
  })
  if (problems.length > 0) {
    console.error(`The deploy did not start:\n\n${problems.map((problem) => `- ${problem}`).join("\n")}`)
    process.exit(1)
  }

  console.log(`Deploying ${git("log", "-1", "--format=%h %s")}`)
  for (const step of STEPS) {
    try {
      execFileSync("npm", step, { stdio: "inherit" })
    } catch (error) {
      console.error(`npm ${step.join(" ")} failed. The deploy stopped.`)
      process.exit(error.status ?? 1)
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
