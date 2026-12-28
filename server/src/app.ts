import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { errorHandler } from './middleware/errorHandler.js'
import { applicationsRouter } from './routes/applications.js'
import { auditEventsRouter } from './routes/auditEvents.js'
import { authRouter } from './routes/auth.js'
import { healthRouter } from './routes/health.js'
import { configurationsRouter } from './routes/configurations.js'
import { integrationRouter } from './routes/integration.js'
import { machineConfigurationsRouter } from './routes/machineConfigurations.js'
import { usersRouter } from './routes/users.js'

export const app = express()

app.set('trust proxy', env.trustProxyHops)

app.use(helmet())
app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  }),
)
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/api/v1/health', healthRouter)
app.use('/api/v1/auth', authRouter)
app.use('/api/v1/applications', machineConfigurationsRouter)
app.use('/api/v1/applications', applicationsRouter)
app.use('/api/v1/configurations', configurationsRouter)
app.use('/api/v1/audit-events', auditEventsRouter)
app.use('/api/v1/users', usersRouter)
app.use('/api/v1/integration', integrationRouter)
app.use(errorHandler)
