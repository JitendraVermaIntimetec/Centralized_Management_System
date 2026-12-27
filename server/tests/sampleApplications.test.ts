import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { hashApiSecret } from '../src/auth/apiSecret.js'
import { hashPassword } from '../src/auth/password.js'
import { app as cmsApp } from '../src/app.js'
import { Application } from '../src/models/application.js'
import { ApiCredential } from '../src/models/apiCredential.js'
import { AuditEvent } from '../src/models/auditEvent.js'
import { Environment } from '../src/models/environment.js'
import { Membership } from '../src/models/membership.js'
import { User } from '../src/models/user.js'
import { createConfigurationGroup } from '../src/services/configurationGroups.js'
import { createEnvironmentConfiguration } from '../src/services/configurations.js'
import { createSupportDeskApp } from '../../samples/support-desk/server/src/app.js'
import { createBillingPortalApp } from '../../samples/billing-portal/server/src/app.js'

const testDatabaseUri =
  'mongodb://127.0.0.1:27017/cms-sample-application-test'

type ListeningServer = {
  server: Server
  baseUrl: string
}

describe('sample application isolation and end-to-end flow', () => {
  let cms: ListeningServer
  let supportDesk: ListeningServer
  let billingPortal: ListeningServer
  let supportApplicationId = ''
  let billingApplicationId = ''
  let supportSecret = ''
  let billingSecret = ''
  let supportProductionSecret = ''

  before(async () => {
    await mongoose.connect(testDatabaseUri)
    await mongoose.connection.dropDatabase()

    const superAdmin = await User.create({
      name: 'Super Admin',
      email: 'super-admin-sample-test@example.com',
      passwordHash: await hashPassword('password1'),
      role: 'super_admin',
      status: 'active',
    })
    const supportAuditor = await User.create({
      name: 'Support Auditor',
      email: 'support-auditor-sample-test@example.com',
      passwordHash: await hashPassword('password1'),
      role: 'auditor',
      status: 'active',
    })

    const supportApplication = await Application.create({
      appCode: 'SUPPORT',
      name: 'Support Desk',
      description: 'Sample support application',
      status: 'active',
      createdBy: superAdmin._id,
    })
    const billingApplication = await Application.create({
      appCode: 'BILLING',
      name: 'Billing Portal',
      description: 'Sample billing application',
      status: 'active',
      createdBy: superAdmin._id,
    })
    supportApplicationId = String(supportApplication._id)
    billingApplicationId = String(billingApplication._id)

    await Membership.create({
      userId: supportAuditor._id,
      applicationId: supportApplication._id,
      role: 'auditor',
      createdBy: superAdmin._id,
    })

    const supportDevelopment = await Environment.create({
      applicationId: supportApplication._id,
      name: 'Development',
      status: 'active',
    })
    const supportProduction = await Environment.create({
      applicationId: supportApplication._id,
      name: 'Production',
      status: 'active',
    })
    const billingDevelopment = await Environment.create({
      applicationId: billingApplication._id,
      name: 'Development',
      status: 'active',
    })

    const supportGroup = await createConfigurationGroup(supportApplicationId, {
      name: 'Operations',
    })
    const billingGroup = await createConfigurationGroup(billingApplicationId, {
      name: 'Payments',
    })

    await createEnvironmentConfiguration(
      supportApplicationId,
      String(supportDevelopment._id),
      String(superAdmin._id),
      {
        groupId: supportGroup.id,
        key: 'SUPPORT_EMAIL',
        dataType: 'string',
        value: 'help@support.example',
      },
    )
    await createEnvironmentConfiguration(
      supportApplicationId,
      String(supportDevelopment._id),
      String(superAdmin._id),
      {
        groupId: supportGroup.id,
        key: 'TICKET_LIMIT',
        dataType: 'number',
        value: 3,
      },
    )
    await createEnvironmentConfiguration(
      supportApplicationId,
      String(supportDevelopment._id),
      String(superAdmin._id),
      {
        groupId: supportGroup.id,
        key: 'FEATURE_ENABLED',
        dataType: 'boolean',
        value: true,
      },
    )
    await createEnvironmentConfiguration(
      billingApplicationId,
      String(billingDevelopment._id),
      String(superAdmin._id),
      {
        groupId: billingGroup.id,
        key: 'INVOICE_PREFIX',
        dataType: 'string',
        value: 'BILL',
      },
    )
    await createEnvironmentConfiguration(
      billingApplicationId,
      String(billingDevelopment._id),
      String(superAdmin._id),
      {
        groupId: billingGroup.id,
        key: 'PAYMENT_TIMEOUT_MS',
        dataType: 'number',
        value: 15000,
      },
    )
    await createEnvironmentConfiguration(
      billingApplicationId,
      String(billingDevelopment._id),
      String(superAdmin._id),
      {
        groupId: billingGroup.id,
        key: 'PAYMENT_PROVIDER_KEY',
        dataType: 'secret',
        value: 'billing-provider-secret',
      },
    )

    supportSecret = 'cms_support-development-secret'
    billingSecret = 'cms_billing-development-secret'
    supportProductionSecret = 'cms_support-production-secret'

    await ApiCredential.create({
      applicationId: supportApplication._id,
      environmentIds: [supportDevelopment._id],
      keyHash: hashApiSecret(supportSecret),
      scopes: ['configurations:read', 'audit:write'],
    })
    await ApiCredential.create({
      applicationId: billingApplication._id,
      environmentIds: [billingDevelopment._id],
      keyHash: hashApiSecret(billingSecret),
      scopes: ['configurations:read', 'audit:write'],
    })
    await ApiCredential.create({
      applicationId: supportApplication._id,
      environmentIds: [supportProduction._id],
      keyHash: hashApiSecret(supportProductionSecret),
      scopes: ['configurations:read', 'audit:write'],
    })

    cms = await listen(cmsApp)
    supportDesk = await listen(
      createSupportDeskApp({
        cmsBaseUrl: cms.baseUrl,
        appCode: 'SUPPORT',
        environment: 'Development',
        apiSecret: supportSecret,
        port: 0,
      }),
    )
    billingPortal = await listen(
      createBillingPortalApp({
        cmsBaseUrl: cms.baseUrl,
        appCode: 'BILLING',
        environment: 'Development',
        apiSecret: billingSecret,
        port: 0,
      }),
    )
  })

  after(async () => {
    await closeServer(supportDesk?.server)
    await closeServer(billingPortal?.server)
    await closeServer(cms?.server)
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })

  it('lets each sample app read only its own development configuration', async () => {
    const supportRuntime = await getJson(`${supportDesk.baseUrl}/api/runtime`)
    const billingRuntime = await getJson(`${billingPortal.baseUrl}/api/runtime`)

    assert.equal(supportRuntime.status, 200)
    assert.equal(supportRuntime.body.application, 'SUPPORT')
    assert.equal(supportRuntime.body.supportEmail, 'help@support.example')
    assert.equal(supportRuntime.body.ticketLimit, 3)
    assert.equal(billingRuntime.status, 200)
    assert.equal(billingRuntime.body.application, 'BILLING')
    assert.equal(billingRuntime.body.invoicePrefix, 'BILL')
    assert.equal(billingRuntime.body.paymentProviderConfigured, true)
    assert.equal(
      JSON.stringify(billingRuntime.body).includes('billing-provider-secret'),
      false,
    )
  })

  it('rejects a credential that tries to read another application', async () => {
    const response = await machineGet(
      cms.baseUrl,
      '/api/v1/applications/BILLING/environments/Development/configurations',
      supportSecret,
    )

    assert.equal(response.status, 403)
    assert.equal(
      response.body.error.message,
      'This credential cannot read that application.',
    )
  })

  it('rejects a development credential that tries to read production', async () => {
    const response = await machineGet(
      cms.baseUrl,
      '/api/v1/applications/SUPPORT/environments/Production/configurations',
      supportSecret,
    )

    assert.equal(response.status, 403)
    assert.equal(
      response.body.error.message,
      'This credential cannot read that environment.',
    )
  })

  it('rejects an invalid or revoked application credential', async () => {
    const invalid = await machineGet(
      cms.baseUrl,
      '/api/v1/applications/SUPPORT/environments/Development/configurations',
      'cms_wrong-secret',
    )
    assert.equal(invalid.status, 401)

    await ApiCredential.updateOne(
      { keyHash: hashApiSecret(supportProductionSecret) },
      { revokedAt: new Date() },
    )
    const revoked = await machineGet(
      cms.baseUrl,
      '/api/v1/applications/SUPPORT/environments/Production/configurations',
      supportProductionSecret,
    )
    assert.equal(revoked.status, 401)
    assert.equal(revoked.body.error.message, 'Application credential is invalid.')
  })

  it('rejects incomplete or invalid sample-app form submissions', async () => {
    const missingDescription = await postJson(`${supportDesk.baseUrl}/api/tickets`, {
      subject: 'Cannot sign in',
      requesterEmail: 'user@example.com',
    })
    const invalidEmail = await postJson(`${supportDesk.baseUrl}/api/tickets`, {
      subject: 'Cannot sign in',
      description: 'Password reset email never arrives.',
      requesterEmail: 'not-an-email',
    })
    const blankSubject = await postJson(`${supportDesk.baseUrl}/api/tickets`, {
      subject: '   ',
      description: 'Password reset email never arrives.',
      requesterEmail: 'user@example.com',
    })
    const invalidAmount = await postJson(`${billingPortal.baseUrl}/api/invoices`, {
      customerName: 'Northwind',
      amount: 0,
    })
    const missingCustomer = await postJson(`${billingPortal.baseUrl}/api/invoices`, {
      amount: 240,
    })

    assert.equal(missingDescription.status, 400)
    assert.equal(missingDescription.body.error.message, 'Description is required.')
    assert.equal(invalidEmail.status, 400)
    assert.equal(invalidEmail.body.error.message, 'Enter a valid requester email.')
    assert.equal(blankSubject.status, 400)
    assert.equal(blankSubject.body.error.message, 'Subject is required.')
    assert.equal(invalidAmount.status, 400)
    assert.equal(invalidAmount.body.error.message, 'Enter a valid invoice amount.')
    assert.equal(missingCustomer.status, 400)
    assert.equal(missingCustomer.body.error.message, 'Customer name is required.')
  })

  it('records sample-app actions as audit events and keeps them isolated', async () => {
    const createdTicket = await postJson(`${supportDesk.baseUrl}/api/tickets`, {
      subject: 'Cannot sign in',
      description: 'Password reset email never arrives.',
      requesterEmail: 'user@example.com',
    })
    const createdInvoice = await postJson(`${billingPortal.baseUrl}/api/invoices`, {
      customerName: 'Northwind',
      amount: 240,
    })

    assert.equal(createdTicket.status, 201)
    assert.equal(
      createdTicket.body.ticket.description,
      'Password reset email never arrives.',
    )
    assert.equal(createdInvoice.status, 201)
    assert.match(createdInvoice.body.invoice.id, /^BILL-/)

    const supportCookie = await login(
      cms.baseUrl,
      'support-auditor-sample-test@example.com',
    )
    const supportSearch = await sessionGet(
      cms.baseUrl,
      `/api/v1/audit-events?applicationId=${supportApplicationId}`,
      supportCookie,
    )
    const billingSearch = await sessionGet(
      cms.baseUrl,
      `/api/v1/audit-events?applicationId=${billingApplicationId}`,
      supportCookie,
    )
    const machineSearch = await machineGet(
      cms.baseUrl,
      `/api/v1/audit-events?applicationId=${supportApplicationId}`,
      supportSecret,
    )

    assert.equal(supportSearch.status, 200)
    assert.equal(
      supportSearch.body.events.some(
        (event: { eventId: string }) =>
          event.eventId === createdTicket.body.eventId,
      ),
      true,
    )
    assert.equal(
      supportSearch.body.events.some(
        (event: { eventId: string }) =>
          event.eventId === createdInvoice.body.eventId,
      ),
      false,
    )
    assert.equal(billingSearch.status, 403)
    assert.equal(machineSearch.status, 401)
    assert.equal(
      await AuditEvent.countDocuments({
        applicationId: billingApplicationId,
        eventId: createdInvoice.body.eventId,
      }),
      1,
    )
  })
})

async function listen(handler: Parameters<typeof createServer>[1]): Promise<ListeningServer> {
  const server = createServer(handler)
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind a TCP port.')
  }
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  }
}

async function closeServer(server: Server | undefined): Promise<void> {
  if (!server) {
    return
  }
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error)
        return
      }
      resolve()
    })
  })
}

async function login(baseUrl: string, email: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'password1' }),
  })
  assert.equal(response.status, 200)
  const cookies = response.headers.getSetCookie()
  assert.equal(cookies.length > 0, true)
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

async function machineGet(baseUrl: string, path: string, secret: string) {
  return getJson(`${baseUrl}${path}`, {
    Authorization: `Bearer ${secret}`,
  })
}

async function sessionGet(baseUrl: string, path: string, cookie: string) {
  return getJson(`${baseUrl}${path}`, { Cookie: cookie })
}

async function getJson(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, { headers })
  return {
    status: response.status,
    body: await response.json(),
  }
}

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return {
    status: response.status,
    body: await response.json(),
  }
}
