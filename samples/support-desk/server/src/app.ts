import express from 'express'
import type { SampleAppConfig } from './config.js'
import { AuditLogger } from './auditLogger.js'
import { CmsClient, CmsRequestError } from './cmsClient.js'
import { errorBody, SampleAppError } from './errors.js'
import { TicketService, TicketStore } from './tickets.js'
import { TicketValidator } from './ticketValidation.js'

export function createSupportDeskApp(config: SampleAppConfig) {
  const app = express()
  const cmsClient = new CmsClient(config)
  const ticketValidator = new TicketValidator()
  const ticketService = new TicketService(
    cmsClient,
    new AuditLogger(config, cmsClient, { id: 'desk-agent-1', type: 'USER' }),
    new TicketStore(),
  )
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/runtime', async (_request, response) => {
    try {
      const connection = await cmsClient.fetchConnection()
      const snapshot = await cmsClient.fetchConfigurations()
      response.json({
        application: connection.application,
        environment: snapshot.environment,
        scopes: connection.scopes,
        version: snapshot.version,
        supportEmail: readString(
          cmsClient.readConfigurationValue(snapshot, 'SUPPORT_EMAIL'),
        ),
        ticketLimit: readNumber(
          cmsClient.readConfigurationValue(snapshot, 'TICKET_LIMIT'),
        ),
        featureEnabled: readBoolean(
          cmsClient.readConfigurationValue(snapshot, 'FEATURE_ENABLED'),
        ),
        configurations: cmsClient.publicConfigurationValues(snapshot),
      })
    } catch (error) {
      sendError(response, error)
    }
  })

  app.get('/api/tickets', (_request, response) => {
    response.json({ tickets: ticketService.listTickets() })
  })

  app.post('/api/tickets', async (request, response) => {
    try {
      const created = await ticketService.createTicket(
        ticketValidator.parseCreateTicketInput(request.body),
      )
      response.status(201).json(created)
    } catch (error) {
      sendError(response, error)
    }
  })

  app.post('/api/tickets/:ticketId/close', async (request, response) => {
    try {
      const closed = await ticketService.closeTicket(
        ticketValidator.parseTicketId(String(request.params.ticketId)),
      )
      response.json(closed)
    } catch (error) {
      sendError(response, error)
    }
  })

  return app
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' ? value : null
}

function readBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function sendError(
  response: express.Response,
  error: unknown,
): void {
  if (error instanceof SampleAppError || error instanceof CmsRequestError) {
    response.status(error.statusCode).json(errorBody(error.message))
    return
  }

  response.status(500).json(errorBody('Unexpected sample application error.'))
}
