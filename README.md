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
npm run dev
```

- Portal: http://localhost:5173
- API health: http://localhost:5000/api/v1/health

The API stays available when MongoDB is down. The health response then reports `database: "disconnected"`.

On Windows PowerShell, copy the example env file with:

```powershell
Copy-Item .env.example .env
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and the portal together |
| `npm run dev:server` | Start the API only |
| `npm run dev:client` | Start the portal only |
| `npm run build` | Compile the API and the portal |

## Layout

```text
client/   React administration portal
server/   Express API
```

Installed server libraries ready for the next phases: `jsonwebtoken`, `bcryptjs`, `zod`, `cookie-parser`, `express-rate-limit`, `swagger-ui-express`, and `mongoose`.

## Delivery phases

1. Foundation: authentication, roles, and this portal shell
2. Application registry, environments, and API credentials
3. Configuration groups, validation, and retrieval
4. Version history, rollback, and explicit sharing
5. Audit event ingestion
6. Audit search, detail, and export
7. Two sample applications plus isolation and end-to-end tests
