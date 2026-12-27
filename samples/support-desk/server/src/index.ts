import { createSupportDeskApp } from './app.js'
import { loadSampleAppConfig } from './config.js'

const config = loadSampleAppConfig()
const app = createSupportDeskApp(config)

app.listen(config.port, () => {
  console.log(`Support Desk API listening on http://localhost:${config.port}`)
})
