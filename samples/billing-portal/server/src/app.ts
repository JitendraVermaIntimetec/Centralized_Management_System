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
import { parseInvoiceId, parseIssueInvoiceInput } from './invoiceValidation.js'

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
      const created = await issueBillingInvoice(
        config,
        parseIssueInvoiceInput(request.body),
      )
      response.status(201).json(created)
    } catch (error) {
      sendError(response, error)
    }
  })

  app.post('/api/invoices/:invoiceId/pay', async (request, response) => {
    try {
      const paid = await markInvoicePaid(
        config,
        parseInvoiceId(String(request.params.invoiceId)),
      )
      response.json(paid)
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
