import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(currentDir, '../../.env') })

export type SampleAppConfig = {
  cmsBaseUrl: string
  appCode: string
  environment: string
  apiSecret: string
  port: number
}

export function loadSampleAppConfig(): SampleAppConfig {
  const cmsBaseUrl = readRequired('CMS_BASE_URL')
  const appCode = readRequired('APP_CODE')
  const environment = readRequired('ENVIRONMENT')
  const apiSecret = readRequired('CMS_API_SECRET')
  const port = Number(process.env.PORT ?? '4102')

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('PORT must be a positive integer.')
  }

  return { cmsBaseUrl, appCode, environment, apiSecret, port }
}

function readRequired(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required. Copy .env.example to .env and fill in the CMS credential.`)
  }
  return value
}
