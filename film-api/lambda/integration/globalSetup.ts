import { MongoMemoryServer } from "mongodb-memory-server"
import { assertLocalUri } from "./assertLocalUri"

export default async () => {
  const server = await MongoMemoryServer.create()
  ;(globalThis as any).__MONGO_SERVER__ = server

  const uri = server.getUri()
  assertLocalUri(uri)
  process.env.MONGODB_URI = uri
}
