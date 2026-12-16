import { app } from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'

async function start(): Promise<void> {
  try {
    await connectDatabase()
    console.log('MongoDB connected')
  } catch {
    console.error(
      'MongoDB is unavailable. The API is running with the database disconnected.',
    )
  }

  app.listen(env.port, () => {
    console.log(`API listening on http://localhost:${env.port}`)
  })
}

start()
