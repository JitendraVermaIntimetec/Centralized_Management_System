import type { SampleAppConfig } from './config.js'

export type CmsConnection = {
  application: string
  environments: string[]
  scopes: string[]
}

export type CmsConfigurationSnapshot = {
  application: string
  environment: string
  version: number
  configurations: Record<string, unknown>
  groups: Record<string, Record<string, unknown>>
  shared: Array<{
    application: string
    configurations: Record<string, unknown>
    groups: Record<string, Record<string, unknown>>
  }>
}

export type CmsAuditEventInput = {
  eventId: string
  environment: string
  eventTime: string
  actor: { id: string; type: 'USER' | 'SERVICE' | 'SYSTEM' }
  action: string
  category?: string
  entity: { type: string; id: string }
  summary?: string
  changes?: Record<string, { before?: unknown; after?: unknown }>
  context?: { requestId?: string }
}

export class CmsRequestError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export async function fetchCmsConnection(
  config: SampleAppConfig,
): Promise<CmsConnection> {
  return cmsRequest<CmsConnection>(config, '/api/v1/integration/connection')
}

export async function fetchCmsConfigurations(
  config: SampleAppConfig,
): Promise<CmsConfigurationSnapshot> {
  const path = `/api/v1/applications/${encodeURIComponent(config.appCode)}/environments/${encodeURIComponent(config.environment)}/configurations`
  return cmsRequest<CmsConfigurationSnapshot>(config, path)
}

export async function submitCmsAuditEvent(
  config: SampleAppConfig,
  event: CmsAuditEventInput,
): Promise<{ event: { eventId: string }; duplicate: boolean }> {
  return cmsRequest(config, '/api/v1/audit-events', {
    method: 'POST',
    body: JSON.stringify(event),
  })
}

export function readConfigurationValue(
  snapshot: CmsConfigurationSnapshot,
  key: string,
): unknown {
  for (const group of Object.values(snapshot.groups)) {
    if (Object.hasOwn(group, key)) {
      return group[key]
    }
  }

  for (const [qualifiedKey, value] of Object.entries(snapshot.configurations)) {
    if (qualifiedKey === key || qualifiedKey.endsWith(`.${key}`)) {
      return value
    }
  }

  return undefined
}

export function publicConfigurationValues(
  snapshot: CmsConfigurationSnapshot,
): Record<string, unknown> {
  const values: Record<string, unknown> = {}

  for (const [qualifiedKey, value] of Object.entries(snapshot.configurations)) {
    const key = qualifiedKey.includes('.')
      ? qualifiedKey.slice(qualifiedKey.indexOf('.') + 1)
      : qualifiedKey
    values[key] = isSecretConfigurationKey(key) ? 'configured' : value
  }

  return values
}

function isSecretConfigurationKey(key: string): boolean {
  return /(secret|password|token|credential|private[_-]?key|api[_-]?key|_key$)/i.test(
    key,
  )
}

async function cmsRequest<T>(
  config: SampleAppConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${config.cmsBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.apiSecret}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    })
  } catch {
    throw new CmsRequestError(503, 'CMS is unreachable.')
  }

  const payload = (await response.json().catch(() => null)) as
    | T
    | { error?: { message?: string } }
    | null

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof payload.error?.message === 'string'
        ? payload.error.message
        : 'CMS request failed.'
    throw new CmsRequestError(response.status, message)
  }

  return payload as T
}
