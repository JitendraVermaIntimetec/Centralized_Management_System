import { HttpError } from './errors.js'
import { isObjectId } from './objectId.js'
import { Application } from '../models/application.js'

export function readRouteParam(params: unknown, name: string): string {
  if (
    typeof params === 'object' &&
    params !== null &&
    name in params &&
    typeof (params as Record<string, unknown>)[name] === 'string'
  ) {
    return (params as Record<string, string>)[name]
  }

  const label = name === 'credentialId' ? 'credential id' : 'application id'
  throw new HttpError(400, `Enter a valid ${label}.`)
}

export async function findApplicationOrThrow(applicationId: string) {
  if (!isObjectId(applicationId)) {
    throw new HttpError(400, 'Enter a valid application id.')
  }

  const application = await Application.findById(applicationId)
  if (!application) {
    throw new HttpError(404, 'Application was not found.')
  }

  return application
}
