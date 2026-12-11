import type { MongoMemoryServer } from "mongodb-memory-server"

export default async () => {
  const server = (globalThis as any).__MONGO_SERVER__ as MongoMemoryServer | undefined
  await server?.stop()
}
