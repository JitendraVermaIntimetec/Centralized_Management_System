import express from 'express'
import type { SampleAppConfig } from './config.js'
import { AuditLogger } from './auditLogger.js'
import { CmsClient, CmsRequestError } from './cmsClient.js'
import { errorBody, SampleAppError } from './errors.js'
import { InvoiceService, InvoiceStore } from './invoices.js'
import { InvoiceValidator } from './invoiceValidation.js'

export function createBillingPortalApp(config: SampleAppConfig) {
  const app = express()
  const cmsClient = new CmsClient(config)
  const invoiceValidator = new InvoiceValidator()
  const invoiceService = new InvoiceService(
    cmsClient,
    new AuditLogger(config, cmsClient, {
      id: 'billing-clerk-1',
      type: 'USER',
    }),
    new InvoiceStore(),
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
        invoicePrefix: readString(
          cmsClient.readConfigurationValue(snapshot, 'INVOICE_PREFIX'),
        ),
        paymentTimeoutMs: readNumber(
          cmsClient.readConfigurationValue(snapshot, 'PAYMENT_TIMEOUT_MS'),
        ),
        paymentProviderConfigured:
          cmsClient.readConfigurationValue(snapshot, 'PAYMENT_PROVIDER_KEY') !==
          undefined,
        configurations: cmsClient.publicConfigurationValues(snapshot),
      })
    } catch (error) {
      sendError(response, error)
    }
  })

  app.get('/api/invoices', (_request, response) => {
    response.json({ invoices: invoiceService.listInvoices() })
  })

  app.post('/api/invoices', async (request, response) => {
    try {
      const created = await invoiceService.issueInvoice(
        invoiceValidator.parseIssueInvoiceInput(request.body),
      )
      response.status(201).json(created)
    } catch (error) {
      sendError(response, error)
    }
  })

  app.post('/api/invoices/:invoiceId/pay', async (request, response) => {
    try {
      const paid = await invoiceService.markInvoicePaid(
        invoiceValidator.parseInvoiceId(String(request.params.invoiceId)),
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
