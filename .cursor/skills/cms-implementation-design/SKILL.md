---
name: cms-implementation-design
description: Apply Clean Code Chapters 6–10 when implementing or changing Centralized Management System objects, services, errors, boundaries, tests, and class responsibilities. Use during CMS feature work involving configuration sharing, audit logging, credentials, authorization, persistence, encryption, or third-party libraries.
---

# CMS Implementation Design (Chapters 6–10)

## Purpose

Use this skill while designing and implementing Centralized Management System behavior. It applies Chapters 6–10 of *Clean Code*:

1. **Chapter 6 — Objects and Data Structures:** Hide object internals, enforce constraints in behavior, and follow the Law of Demeter.
2. **Chapter 7 — Error Handling:** Use exceptions, distinct failure responses, and empty results instead of `null`.
3. **Chapter 8 — Boundaries:** Isolate MongoDB, hashing, encryption, and application APIs behind project-owned boundaries.
4. **Chapter 9 — Unit Tests:** Treat tests as part of development and protect isolation, versioning, permissions, and confidentiality.
5. **Chapter 10 — Classes:** Keep one responsibility per class or module and separate CMS services by reason to change.

Use this skill together with `cms-pre-implementation` for Chapters 1–5. This skill does not replace naming, function, comment, or formatting guidance.

This is a practical guide, not a rigid law. Do not introduce services, interfaces, or test scaffolding that the change does not need. Do not use a feature request as cover for a repository-wide rewrite.

## Project context

This platform lets registered applications share environment-scoped configuration and, later, submit audit events. Human users sign in with JWT cookie sessions. Applications authenticate with separate API credentials.

Current implementation facts that new work must respect:

- The API is one deployable Express app. Logical services may live as modules inside `server/src`; do not split into microservices unless the request asks for that.
- Routes currently talk to Mongoose in several places. New or substantially changed behavior should move persistence and domain rules behind focused helpers or services rather than growing controller train-wrecks.
- Human authentication and application credentials are already separate. Keep them that way.
- API secrets are hashed. Public credential responses must never return `keyHash` or a previously issued secret.
- Configuration values are stored as current values plus immutable `ConfigurationVersion` records. Updates create a new version; they do not overwrite history.
- Secret configuration values are masked in ordinary portal responses. Do not log secret values, hashes, or raw tokens.
- Error responses use `{ error: { message } }` through `HttpError` and `errorHandler`.
- Audit ingestion, rollback, configuration encryption, and an automated test runner are not fully in place yet. Add them when the requested feature needs them; do not pretend they already exist.

Intended service responsibilities, even while everything remains one application:

- **Application service:** registration, environments, and application lookup.
- **Credential service:** issue, hash, validate, rotate, and revoke application credentials.
- **Configuration service:** create, update, retrieve, and later share configuration values.
- **Version service:** history, publish, and rollback as new versions based on earlier values.
- **Audit service:** validate, store, search, and export audit events.
- **Authorization service:** user roles, memberships, and application or environment permissions.

## Mandatory workflow

### 1. Identify the design responsibilities

Before editing:

- Name the behavior being added: publish, retrieve, authorize, ingest, export, rotate, or similar.
- Decide whether the data is an object with rules or a data structure that mainly stores facts.
- Identify which service owns the behavior and which callers should remain unaware of persistence details.
- List the distinct failure cases and the external systems involved.
- List the tests that would prove isolation, permissions, versioning, or confidentiality.

If ownership or failure behavior is unclear, ask before inventing a rule.

### 2. Inspect the current boundary

- Trace the route, middleware, model, mapper, and portal API helper that already own similar behavior.
- Reuse `HttpError`, Zod validation, public mappers, `requireAuth`, `requireApplicationCredential`, `requireCredentialScope`, and `loadApplicationAccess` when they fit.
- Check whether a route is reaching through several documents or models. If a change touches that flow, hide the extra hops behind a named operation.
- Do not add a new abstraction until the existing design has been inspected.

### 3. Plan the smallest design that satisfies the request

State:

- Objects versus data structures involved.
- Service or module ownership.
- Error cases and response distinctions.
- Boundary wrappers for MongoDB, hashing, encryption, or outbound APIs.
- Tests to add or the reason tests cannot yet run.
- Whether existing route-level persistence should stay untouched because it is outside the change.

## Chapter 6 — Objects and data structures

Objects hide data and expose behavior. Data structures expose data and have little or no behavior.

- Treat publish, update, rollback, credential rotation, and authorization decisions as behavior. Do not implement them as unguarded field updates from a route.
- Treat audit records as data structures: who acted, what happened, which application and environment, and what changed. Keep storage and query behavior in an audit service rather than in the record itself.
- Do not add getters and setters for every field. Expose the operation the caller actually needs.
- Enforce constraints inside the owning behavior. A configuration update should validate type, status, and permission before creating the next version.
- Keep previous configuration versions. Rollback must create a new version from an older value; it must not rewrite or delete history.
- Return derived or safe views when callers do not need raw internals. Portal and machine APIs should receive public mappers, not Mongoose documents with secrets.

Law of Demeter:

- A route or controller should talk to its immediate collaborators: middleware, a service, or a mapper.
- Do not let a controller walk `credential.application.environment.configuration` or issue several unrelated model queries when a named service operation can own that lookup.
- A function may use objects it creates, its arguments, and its direct fields. It should not navigate a chain of strangers.
- Portal pages should call `client/src/api` helpers, not assemble backend document graphs.

When touching an existing route that still queries models directly, improve the touched path if the new behavior would otherwise deepen the chain. Do not convert every untouched route in the same change.

## Chapter 7 — Error handling

- Use `HttpError` and thrown validation failures for unsuccessful operations. Do not return magic status codes or empty success payloads for authentication or authorization failures.
- Keep the standard error body: `{ error: { message } }`.
- Give different failures distinct responses:
  - Invalid, expired, or revoked application credentials: authentication error, never an empty configuration payload.
  - Unknown application, configuration, or environment: not-found when the caller is allowed to know it is missing.
  - Valid caller without application, environment, or scope access: forbidden.
  - Invalid configuration keys, types, or values: bad request.
  - Duplicate application code, membership, or configuration key: conflict.
- Prefer empty arrays or empty objects over `null` for list and map results, such as `configurations: {}` or `environments: []`.
- Do not return `null` to mean “not allowed” or “not found.”
- `toPublicConfiguration` currently uses `value: null` to hide a secret. Preserve that masking contract unless the request is specifically about secret retrieval. Never substitute a fake secret or leak the real value.
- Do not pass `null` into functions that then need extra null checks if an empty collection or a required lookup with `HttpError` is clearer.
- Catch errors at the route boundary and forward them with `next(error)`. Do not swallow failures.

Audit ingestion, when implemented:

- Reject malformed events and record why they were rejected.
- Treat a duplicate application-and-event identifier as an idempotent success or a clear non-unique result, not as a second stored event.
- Do not store an invalid event as if it were accepted.

Validate configuration data before creating a new version. An invalid update must leave the current version unchanged.

## Chapter 8 — Boundaries

This platform is the boundary between independent applications. Applications must not read each other’s databases. They communicate through the versioned REST API under `/api/v1`.

- Keep machine routes on application credentials and portal routes on user sessions.
- Encapsulate third-party details behind project modules:
  - MongoDB and Mongoose stay behind models, lookups, and services.
  - Password hashing stays in `auth/password`.
  - API secret creation and hashing stay in `auth/apiSecret`.
  - JWT session handling stays in `auth/session`.
  - Future configuration encryption and decoding must live in one boundary module, not in routes or pages.
- If a library or database API changes, the rest of the application should keep calling the CMS wrapper.
- Do not leak Mongoose documents, bcrypt hashes, JWT payloads, or encryption internals through HTTP responses.
- Store only a hash of an application API secret. Show the raw secret once at issuance or rotation.
- When configuration encryption is added, persist ciphertext, decrypt only for authorized retrieval, and keep plaintext out of logs.
- Write learning tests before relying on a new third-party behavior such as hashing, encryption, token expiry, or MongoDB unique indexes.
- Sample applications must use the same API contract as real integrations so incompatibilities appear early.

## Chapter 9 — Unit tests

Testing is part of the change, especially for isolation and confidentiality.

When a test runner exists, follow TDD where the behavior is new and the risk is real:

1. Write a failing test for the required behavior.
2. Write only enough test code to show the failure.
3. Write only enough production code to make the test pass.

Keep tests F.I.R.S.T.:

- **Fast:** prefer unit tests around services, mappers, hashing, and authorization over slow full-stack checks for every rule.
- **Independent:** one test must not depend on another test’s leftover data.
- **Repeatable:** tests must not depend on a developer’s local secrets or a shared mutable database state.
- **Self-validating:** assert the outcome; do not require manual log inspection.
- **Timely:** add or update tests with the production change.

Configuration tests should cover:

- An application cannot read another application’s configuration.
- A development credential cannot read production values.
- Only permitted keys or environments are returned.
- An update creates a new version and leaves the previous version intact.
- Rollback, when present, creates a new version from older data.
- Secret values stay protected in ordinary API responses and logs.

Audit tests should cover:

- Valid events are stored.
- Invalid events are rejected with a reason.
- Duplicate events are not stored again.
- Only authorized users can export audit records.

This repository does not currently define a test script. If tests cannot run yet, add the smallest project-local test setup needed for the behavior under change, or state clearly that the checks remain unverified. Do not claim tests passed unless they ran. Browser and build checks still apply to UI and compile-time work.

## Chapter 10 — Classes and modules

A class or module should have one responsibility and one primary reason to change.

- Keep route modules focused on HTTP: parse input, call the owning operation, and shape the response.
- Keep credential issuance out of configuration routes, and keep audit storage out of configuration services.
- Keep authorization decisions in authorization helpers or services, not scattered as one-off role checks with diverging messages.
- Prefer cohesive modules: functions that change together should live together.
- Depend on a project-owned operation such as `hashApiSecret` or `loadApplicationAccess` rather than on a third-party API sprinkled through callers.
- Do not create a class for every helper. In this TypeScript codebase, a focused module is acceptable when a class would add no state or invariants.
- If a module starts owning registration, credentials, configuration, and audit together, split it.

Human user authentication and application credentials follow different security rules. Do not reuse password hashing, session cookies, or user-role checks as a substitute for API credential validation.

## Implementation rules

1. Put new domain behavior in the owning service or module, not in a growing route handler.
2. Keep controllers from accessing unrelated documents or database details directly.
3. Preserve immutable configuration history.
4. Return distinct, standardized errors and empty collections instead of ambiguous `null` results.
5. Keep MongoDB, hashing, encryption, and external APIs behind boundaries.
6. Add tests for isolation, permissions, versioning, idempotency, and secret handling when those behaviors change.
7. Keep the initial release as one deployable application with separate responsibilities.
8. Avoid unrelated refactors. Improve the path being changed; do not redesign the whole server in the same task.

Verify with the checks this repo has:

- `npm run build` from the repo root
- `npm run lint -w cms-client` after portal changes
- Targeted tests when a runner exists
- Browser verification for UI, routing, or rendered data

## Final self-review checklist

### Objects, data, and services
- [ ] Behavior with rules lives in an object, service, or focused module.
- [ ] Audit-style records remain data structures with storage owned by a service.
- [ ] Controllers do not navigate unrelated object or document chains.
- [ ] Configuration history is retained; updates and rollbacks create new versions.
- [ ] Each changed module has one primary responsibility.

### Errors
- [ ] Failures use `HttpError` or existing validation errors.
- [ ] Authentication, authorization, missing resources, and invalid input are distinct.
- [ ] Invalid credentials do not return an empty configuration payload.
- [ ] List results use empty collections rather than `null`.
- [ ] Secret values remain masked or otherwise protected.

### Boundaries and security
- [ ] Applications communicate only through the CMS API.
- [ ] Hashing, sessions, persistence, and encryption stay behind project modules.
- [ ] Raw secrets, hashes, and plaintext secrets are not logged or re-exposed.
- [ ] Human sessions and application credentials remain separate.

### Tests
- [ ] Isolation, environment access, versioning, and confidentiality were tested or explicitly left unverified.
- [ ] Tests are independent and self-validating when they exist.
- [ ] No claim of passing tests was made without running them.

## Expected response format before coding

For non-trivial work, include:

1. **Understanding:** the behavior and the owning responsibility.
2. **Design:** objects versus data structures, service ownership, and Demeter concerns.
3. **Errors and boundaries:** distinct failures and third-party wrappers.
4. **Tests:** isolation, permission, version, audit, or confidentiality cases.
5. **Questions/assumptions:** only genuine blockers.

Keep this analysis proportionate. A trivial change does not need a service-layer redesign.
