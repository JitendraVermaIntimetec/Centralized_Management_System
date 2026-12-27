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
  issueBillingInvoice,
  listBillingInvoices,
  markInvoicePaid,
} from './invoices.js'

export function createBillingPortalApp(config: SampleAppConfig) {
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
        invoicePrefix: readString(
          readConfigurationValue(snapshot, 'INVOICE_PREFIX'),
        ),
        paymentTimeoutMs: readNumber(
          readConfigurationValue(snapshot, 'PAYMENT_TIMEOUT_MS'),
        ),
        paymentProviderConfigured:
          readConfigurationValue(snapshot, 'PAYMENT_PROVIDER_KEY') !== undefined,
        configurations: publicConfigurationValues(snapshot),
      })
    } catch (error) {
      sendError(response, error)
    }
  })

  app.get('/api/invoices', (_request, response) => {
    response.json({ invoices: listBillingInvoices() })
  })

  app.post('/api/invoices', async (request, response) => {
    try {
      const customerName = readRequiredText(
        request.body?.customerName,
        'Customer name is required.',
      )
      const amount = readAmount(request.body?.amount)
      const created = await issueBillingInvoice(config, { customerName, amount })
      response.status(201).json(created)
    } catch (error) {
      sendError(response, error)
    }
  })

  app.post('/api/invoices/:invoiceId/pay', async (request, response) => {
    try {
      const paid = await markInvoicePaid(config, String(request.params.invoiceId))
      response.json(paid)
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

function readAmount(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new SampleAppError(400, 'Enter a valid invoice amount.')
  }
  return amount
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' ? value : null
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
