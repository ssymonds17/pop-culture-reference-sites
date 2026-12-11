import { assertLocalUri } from "./assertLocalUri"

assertLocalUri(process.env.MONGODB_URI)
process.env.POWERTOOLS_LOG_LEVEL = "SILENT"
