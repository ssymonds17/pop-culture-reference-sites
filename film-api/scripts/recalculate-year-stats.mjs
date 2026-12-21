// Recalculates the stats of every year through the API; see "Scripts" in the README.
import { env, fetchJson, mintToken } from "./api.mjs"

const unknownArgs = process.argv.slice(2).filter((arg) => arg !== "--dry-run")
if (unknownArgs.length > 0) {
  console.error(`Unknown argument "${unknownArgs[0]}". Expected --dry-run`)
  process.exit(1)
}
const DRY_RUN = process.argv.includes("--dry-run")

const apiUrl = env("FILM_API_URL")
const { data: years } = await fetchJson(`${apiUrl}/years`)

for (const { year, yearScore } of years) {
  if (DRY_RUN) {
    console.log(`${year}: ${yearScore.toFixed(2)}`)
    continue
  }
  const token = await mintToken()
  const updated = await fetchJson(`${apiUrl}/year/${year}/stats`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
  })
  console.log(`${year}: ${yearScore.toFixed(2)} → ${updated.yearScore.toFixed(2)}`)
}

console.log(`\n${years.length} years${DRY_RUN ? " (dry run, nothing written)" : " recalculated"}`)
