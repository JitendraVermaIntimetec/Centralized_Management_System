import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { healthRouter } from './routes/health.js'

export const app = express()

app.use(helmet())
app.use(
  cors({
    origin: env.clientOrigin,
  }),
)
app.use(express.json({ limit: '1mb' }))
app.use('/api/v1/health', healthRouter)
