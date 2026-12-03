// Film API and Clerk access for the scripts; run them with --env-file=.env.
export const env = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set; run with --env-file=.env`)
  return value
}

export const fetchJson = async (url, init = {}) => {
  const response = await fetch(url, init)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${url} returned ${response.status}: ${body.message ?? JSON.stringify(body)}`)
  }
  return body
}

export const getFilm = async (id) => (await fetchJson(`${env("FILM_API_URL")}/film/${id}`)).data

export const patchFilm = async (id, body, token) =>
  fetchJson(`${env("FILM_API_URL")}/film/${id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

const clerk = (path, init = {}) =>
  fetchJson(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env("CLERK_SECRET_KEY")}`, "Content-Type": "application/json" },
  })

// Clerk can only mint tokens for an existing session, so the user must be signed in on the site.
export const mintToken = async () => {
  const users = await clerk("/users?limit=2")
  if (users.length !== 1) throw new Error(`Expected one Clerk user, found ${users.length}`)
  const sessions = await clerk(`/sessions?status=active&user_id=${users[0].id}`)
  if (sessions.length === 0) throw new Error("No active Clerk session: sign in on the site, then run write again")
  const latest = sessions.reduce((a, b) => (b.last_active_at > a.last_active_at ? b : a))
  const { jwt } = await clerk(`/sessions/${latest.id}/tokens`, { method: "POST", body: "{}" })
  return jwt
}
