import mongoose from 'mongoose'
import { env } from './env.js'

const connectedState = 1

export async function connectDatabase(): Promise<void> {
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 5000,
  })
}

export function databaseStatus(): 'connected' | 'disconnected' {
  if (mongoose.connection.readyState === connectedState) {
    return 'connected'
  }
  return 'disconnected'
}
