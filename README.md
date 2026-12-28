# Centralized Management System

Administration platform for configuration sharing and audit log management across multiple applications. Registered applications read their own environment-scoped settings and submit activity events through secured REST APIs.

Initial scope is those two modules. Notification delivery, message brokers, and microservice deployment are outside this release.

## Stack

- React, TypeScript, and Vite for the administration portal
- Node.js, Express, and TypeScript for the API
- MongoDB and Mongoose for persistence
- JWT for platform users and separate API credentials for applications

## Local setup

Requirements: Node.js 22+ and MongoDB running locally.

```bash
cp .env.example .env
npm install
```

Start the API in one terminal:

```bash
cd server
npm start
```

Start the portal in another terminal:

```bash
cd client
npm run dev
```

- Portal: http://localhost:5173
- API health: http://localhost:5000/api/v1/health

`npm start` in `server` uses nodemon and restarts when files under `server/src` change.

The API stays available when MongoDB is down. The health response then reports `database: "disconnected"`. Signup, login, and password reset need MongoDB.

## Password reset

Use **Forgot password?** on the sign-in page. CMS emails a one-time reset link. In development, `MAIL_TRANSPORT=console` prints that email in the API terminal. Set `MAIL_TRANSPORT=smtp` and the SMTP values in `.env` to send real mail. Outside development and test, `smtp` is required. Resetting a password signs out existing sessions, and each account can request one reset link per `PASSWORD_RESET_COOLDOWN_MS`. When the API runs behind a reverse proxy, set `TRUST_PROXY_HOPS` to the number of proxies so rate limits apply to each client.

For Gmail, turn on 2-Step Verification, create an App Password, and set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, and the same Gmail address in `SMTP_USER` and `MAIL_FROM`. Use the App Password as `SMTP_PASS`.

On Windows PowerShell, copy the example env file with:

```powershell
Copy-Item .env.example .env
```

## Scripts

| Command | Where | Purpose |
| --- | --- | --- |
| `npm start` | `server` | Start the API with nodemon |
| `npm run dev` | `client` | Start the portal |
| `npm run build` | repo root | Compile the API, portal, and sample applications |
| `npm test` | repo root | Run server tests, including sample-app isolation |

## Layout

```text
client/                 React administration portal
server/                 Express API
samples/support-desk    Sample application that reads CMS config and writes audit events
samples/billing-portal  Second sample application used to prove isolation
```

Installed server libraries ready for the next phases: `jsonwebtoken`, `bcryptjs`, `zod`, `cookie-parser`, `express-rate-limit`, `swagger-ui-express`, and `mongoose`.

## Sample applications

Register two applications in the portal, create a `Development` environment for each, publish the keys below, and issue a credential with `configurations:read` and `audit:write`. Copy each secret into the matching sample `.env` file. Sample apps call CMS from their own backend, so the browser never receives the credential secret.

Support Desk keys: `SUPPORT_EMAIL`, `TICKET_LIMIT`, `FEATURE_ENABLED`  
Billing Portal keys: `INVOICE_PREFIX`, `PAYMENT_TIMEOUT_MS`, `PAYMENT_PROVIDER_KEY`

```powershell
Copy-Item samples/support-desk/.env.example samples/support-desk/.env
Copy-Item samples/billing-portal/.env.example samples/billing-portal/.env
npm run dev:support-desk
npm run dev:billing-portal
```

- Support Desk: http://localhost:5174
- Billing Portal: http://localhost:5175

## Audit events

Applications submit events to `POST /api/v1/audit-events` with an API credential that has the `audit:write` scope. Sample applications record those events through `AuditLogger` after a successful action.

CMS also records its own actions through `AuditRecorder`: credential issue, rotate, and revoke; configuration publish, update, and rollback; share-grant create and status change; audit export; and password-reset completion. Those records never include API secrets, password values, or secret configuration values. If the audit write fails after the action succeeds, CMS logs the failure and still returns the result so a rotated credential is not lost.

- String fields have maximum lengths. `changes` must use `{ field: { before, after } }` and stay within 50 fields and 16 KB.
- Field names that look like passwords, tokens, cookies, or keys are rejected. Secret values written into `summary` or change values are not scanned.
- The ingest route is rate limited. CSV export asks you to narrow the filters when more than 1000 events match.
- Portal search can filter by category. Super Admins can review rejected events at `/audit/rejections`.

## Delivery phases

1. Foundation: authentication, roles, and this portal shell
2. Application registry, environments, and API credentials
3. Configuration groups, validation, and retrieval
4. Version history, rollback, and explicit sharing
5. Audit event ingestion
6. Audit search, detail, and export
7. Two sample applications plus isolation and end-to-end tests