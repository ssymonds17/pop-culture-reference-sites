import mongoose from "mongoose"
import { connectToDatabase } from "../mongodb"

// deleteMany keeps the indexes that a drop would remove.
beforeEach(async () => {
  await connectToDatabase()
  const collections = await mongoose.connection.db!.collections()
  await Promise.all(collections.map((collection) => collection.deleteMany({})))
})

afterAll(async () => {
  await mongoose.disconnect()
})
