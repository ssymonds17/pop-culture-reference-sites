const LOCAL_HOSTS = ["127.0.0.1", "localhost"]

// The tests delete every document, so they must never reach a remote database.
export const assertLocalUri = (uri: string | undefined) => {
  const hostname = uri ? new URL(uri).hostname : undefined
  if (!hostname || !LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Integration tests need a local MONGODB_URI, not ${hostname ?? "none"}`)
  }
}
