import { Router } from 'express'
import { databaseStatus } from '../config/database.js'

export const healthRouter = Router()

healthRouter.get('/', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'centralized-management-system',
    database: databaseStatus(),
  })
})
