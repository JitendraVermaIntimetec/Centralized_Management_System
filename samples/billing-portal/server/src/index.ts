import { createBillingPortalApp } from './app.js'
import { loadSampleAppConfig } from './config.js'

const config = loadSampleAppConfig()
const app = createBillingPortalApp(config)

app.listen(config.port, () => {
  console.log(`Billing Portal API listening on http://localhost:${config.port}`)
})
