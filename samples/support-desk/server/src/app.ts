import express from 'express'
import type { SampleAppConfig } from './config.js'
import {
  CmsRequestError,
  fetchCmsConfigurations,
  fetchCmsConnection,
  publicConfigurationValues,
  readConfigurationValue,
} from './cmsClient.js'
import { errorBody, SampleAppError } from './errors.js'
import {
  closeSupportTicket,
  createSupportTicket,
  listSupportTickets,
} from './tickets.js'

export function createSupportDeskApp(config: SampleAppConfig) {
  const app = express()
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/runtime', async (_request, response) => {
    try {
      const connection = await fetchCmsConnection(config)
      const snapshot = await fetchCmsConfigurations(config)
      response.json({
        application: connection.application,
        environment: snapshot.environment,
        scopes: connection.scopes,
        version: snapshot.version,
        supportEmail: readString(readConfigurationValue(snapshot, 'SUPPORT_EMAIL')),
        ticketLimit: readNumber(readConfigurationValue(snapshot, 'TICKET_LIMIT')),
        featureEnabled: readBoolean(
          readConfigurationValue(snapshot, 'FEATURE_ENABLED'),
        ),
        configurations: publicConfigurationValues(snapshot),
      })
    } catch (error) {
      sendError(response, error)
    }
  })

  app.get('/api/tickets', (_request, response) => {
    response.json({ tickets: listSupportTickets() })
  })

  app.post('/api/tickets', async (request, response) => {
    try {
      const subject = readRequiredText(request.body?.subject, 'Subject is required.')
      const description = readRequiredText(
        request.body?.description,
        'Description is required.',
      )
      const requesterEmail = readRequiredText(
        request.body?.requesterEmail,
        'Requester email is required.',
      )
      const created = await createSupportTicket(config, {
        subject,
        description,
        requesterEmail,
      })
      response.status(201).json(created)
    } catch (error) {
      sendError(response, error)
    }
  })

  app.post('/api/tickets/:ticketId/close', async (request, response) => {
    try {
      const closed = await closeSupportTicket(
        config,
        String(request.params.ticketId),
      )
      response.json(closed)
    } catch (error) {
      sendError(response, error)
    }
  })

  return app
}

function readRequiredText(value: unknown, message: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new SampleAppError(400, message)
  }
  return value.trim()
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
