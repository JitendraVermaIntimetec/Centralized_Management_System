---
name: cms-pre-implementation
description: Apply Clean Code Chapters 1–5 before implementing features, bug fixes, refactors, or API/UI changes in the Centralized Management System. Use at the start of implementation work in this MERN TypeScript repo to inspect existing Express, Mongoose, and React patterns, plan readable names and small functions, keep CMS auth and validation conventions, and preserve consistent formatting.
---

# CMS Pre-Implementation (Chapters 1–5)

## Purpose

Before writing or changing code in this Centralized Management System, use the principles in the first five chapters of *Clean Code*:

1. **Chapter 1 — Clean Code:** Treat code as a communication artifact. Prefer readable, maintainable code over code that merely works today. Leave the touched area cleaner than you found it without expanding scope into unrelated redesign.
2. **Chapter 2 — Meaningful Names:** Names should reveal intent, avoid misleading information, and be consistent and searchable.
3. **Chapter 3 — Functions:** Keep functions small, focused, and at one level of abstraction. Minimize arguments and side effects; separate queries from commands; handle errors clearly; avoid duplication.
4. **Chapter 4 — Comments:** Prefer expressive code over explanatory comments. Comments should add information that code cannot reasonably communicate.
5. **Chapter 5 — Formatting:** Formatting is for communication. Follow this repository's existing conventions and keep related code visually grouped.

This skill is a practical guide, not a rigid style law. Do not mechanically apply a rule when doing so would make the code less clear or conflict with established project conventions.

## Project context

This is a MERN administration platform for configuration sharing and audit log management across registered applications.

- `client/`: React, TypeScript, Vite, React Router, Axios
- `server/`: Node.js, Express, TypeScript, Mongoose, Zod, JWT cookie sessions
- API prefix: `/api/v1`
- Platform roles: `super_admin`, `application_admin`, `developer`, `auditor`
- Current delivery focus is in `README.md`. Do not invent later-phase behavior unless the request asks for it.

Reuse the patterns already in the repo:

- Server imports are ESM and use `.js` extensions.
- Route bodies are validated with Zod schemas declared beside the route.
- Expected API failures throw `HttpError`; unexpected errors go to `next(error)` and `errorHandler`.
- Protected routes compose `requireDatabase`, `requireAuth`, and `requireSuperAdmin` as needed.
- Public responses use mappers such as `toPublicUser` and `toPublicApplication`. Never return `passwordHash` or other secrets.
- Portal pages live in `client/src/pages`, call `apiClient`, and surface failures with `readApiError`.
- Super Admin screens wrap content in `RequireSuperAdmin`. Authenticated screens sit behind `RequireAuth`.

## Mandatory workflow: do this before implementation

### 1. Understand the request

- Restate the feature or bug in one or two sentences.
- Identify the user-visible behavior and the expected outcome.
- List important inputs, outputs, validation rules, failure cases, and relevant permissions.
- Identify what is explicitly out of scope.
- If a requirement is ambiguous and affects design or behavior, ask a focused question before coding. Do not invent business rules.

### 2. Inspect the existing code first

- Find the current entry point, related models, routes, middleware, API helpers, pages, and components.
- Trace the existing flow far enough to understand where the behavior belongs.
- Look for existing patterns that solve a similar problem. Reuse established project conventions rather than introducing a new pattern without a reason.
- Check naming, formatting, error handling, auth, mapping, and validation conventions in nearby code.
- Do not assume a new service, repository, DTO, hook, or abstraction is needed until the existing design has been inspected.
- Avoid unrelated refactoring and broad redesign.

### 3. Make a small implementation plan

Before editing, present a concise plan containing:

- Files likely to change.
- The responsibility of each proposed change.
- The main execution flow across API and portal when both are involved.
- Validation, authorization, and error-handling approach.
- Checks to run after the change.
- Any assumptions or unresolved questions.

Prefer the smallest cohesive change that fully satisfies the requirement. If the plan introduces a new abstraction, explain why it is needed and what responsibility it owns.

### 4. Apply the five chapters while designing

#### Chapter 1 — Clean code and responsibility

- Optimize for the next developer understanding and safely changing the code.
- Do not knowingly add duplication, confusing control flow, misleading names, or unnecessary complexity.
- Avoid both extremes: do not cram everything into one large route or component, and do not create files or helpers for every trivial line.
- Do not use a feature request as an excuse for a Grand Redesign.
- Follow the Boy Scout Rule in the touched area: make small, relevant improvements, but do not change unrelated code.
- If a requested shortcut creates an obvious maintainability problem, explain the trade-off and suggest a proportionate alternative.

#### Chapter 2 — Meaningful names

For every new or changed identifier, check:

- **Intent:** Can a reader understand what it represents or does without decoding it?
- **Precision:** Does it avoid vague names such as `data`, `info`, `temp`, `obj`, `manager`, `helper`, or `process` when a domain-specific name is available?
- **No disinformation:** Does it avoid implying a type, behavior, or scope that is not true?
- **Meaningful distinction:** Are similarly named variables genuinely different in meaning?
- **Pronounceable and searchable:** Can teammates discuss and search for it easily?
- **No unnecessary encoding:** Do not add type prefixes or cryptic abbreviations.
- **One word per concept:** Use consistent terms for the same responsibility across the codebase.
- **Problem/solution domain:** Use CMS language such as `application`, `membership`, `appCode`, `super_admin`, and `configuration` when that is the business meaning; use technical terms when they are the clearest description.

TypeScript and React naming guidance:

- Follow this repository's conventions. Use `PascalCase` for React components, types, and Mongoose models; `camelCase` for functions, variables, and object fields; `*Page` for route pages; `require*` for auth/database middleware.
- Keep server files camelCase (`requireAuth.ts`, `errorHandler.ts`) and portal components PascalCase (`UsersPage.tsx`, `PortalShell.tsx`).
- Do not repeat the containing type in every member without a reason. Inside an application-focused module, `name` may be clearer than `applicationName` if the surrounding type already supplies that context.
- Use intention-revealing names such as `listUsersWithMemberships`, `mapUserToApplication`, or `toPublicApplication`, rather than `process`, `doWork`, or `handleData`.
- Boolean names should read naturally, such as `isLoading`, `isSubmitting`, `passwordIsValid`, or `signupOpen`.
- Avoid cute names, puns, and inconsistent synonyms.

Do not rename unrelated existing identifiers as part of a feature unless the rename is necessary for correctness or the user asks for cleanup.

#### Chapter 3 — Small, focused functions

For each function you add or modify:

- It should do one thing and do it well.
- Keep one level of abstraction per function. High-level orchestration should read like a sequence of meaningful steps; implementation details belong in focused lower-level functions.
- Keep functions short enough to understand quickly. There is no universal line limit; split when a function has multiple responsibilities or becomes difficult to follow.
- Use descriptive names. A function name should communicate its action or query.
- Minimize arguments. Avoid long parameter lists; use an input object when several values form one meaningful concept, as the portal API helpers already do. Do not create a type solely to avoid two or three clear arguments.
- Avoid boolean flag arguments when they make one function perform two different behaviors. Prefer separate intention-revealing functions or an explicit options type when justified.
- Avoid hidden side effects. A function that appears to query should not unexpectedly mutate state, save data, or trigger external work.
- Apply Command–Query Separation where practical: a function should either return information or change state, not ambiguously do both.
- Avoid confusing mutation of caller-owned objects.
- Do not duplicate logic. Extract shared behavior only when the common responsibility is real and the abstraction improves clarity. Reuse helpers such as `isObjectId`, `isDuplicateKeyError`, `readApiError`, and public mappers.
- Prefer `HttpError` and Zod failures for expected API problems. Handle errors at the route or `errorHandler` boundary; do not swallow errors or use broad catch blocks without a clear recovery or translation purpose.
- Keep error handling separate from the happy-path logic where practical.

Guard-clause guidance:

- Use early returns or thrown `HttpError` values to reject invalid or exceptional cases when they make the main path flatter and clearer.
- Do not force a single return statement if it creates unnecessary nesting or a temporary result variable.
- Multiple returns are acceptable when they improve readability. Keep control flow straightforward and consistent with the surrounding code.

Example:

```ts
usersRouter.post('/', async (request, response, next) => {
  try {
    const input = createUserSchema.parse(request.body)
    if (!isObjectId(input.applicationId)) {
      throw new HttpError(400, 'Enter a valid application id.')
    }

    const application = await Application.findById(input.applicationId)
    if (!application) {
      throw new HttpError(404, 'Application was not found.')
    }

    response.status(201).json({ user: toPublicUser(createdUser) })
  } catch (error) {
    next(error)
  }
})
```

This is an illustration, not a requirement to use this exact structure. Follow the project's established validation and exception conventions.

#### Chapter 4 — Comments

Default to making code explain itself through good names, small functions, and clear structure.

Before adding a comment, ask: **Could I make this clear by changing the name, extracting a function, or simplifying the code?**

Avoid:

- Comments that merely repeat the code.
- Comments that are misleading or stale.
- Journal/history comments, author bylines, noisy comments, and comments that state the obvious.
- Commented-out code. Delete unused code; version control preserves history.
- Large function-header comments that compensate for unclear functions.
- Comments containing information that belongs elsewhere or is not relevant to the code nearby.

Comments can be appropriate for:

- Legal/licensing requirements.
- Important intent or business rationale that is not obvious from the implementation.
- Clarification of a genuinely non-obvious constraint, such as why signup closes after the first Super Admin exists.
- Warnings about a consequence or dangerous usage, such as secret handling.
- TODOs that are actionable and meaningful.
- Public API documentation where it helps consumers understand the contract.

Keep comments accurate and close to the code they explain. Never add a comment just to make code appear documented.

#### Chapter 5 — Formatting

- Follow nearby files, TypeScript config, and client Oxlint rules.
- Use the repo's current style: 2-space indent, single quotes, no semicolons, trailing commas in multiline lists.
- Server relative imports keep the `.js` extension. Client imports omit file extensions.
- Use consistent indentation, spacing, braces, and line breaks.
- Separate distinct concepts with vertical whitespace; keep tightly related statements together.
- Keep related declarations and helper functions near the code that uses them when that improves navigation.
- Put high-level flow before lower-level details where practical (the "newspaper" ordering). Route handlers and page components should stay near the top; helpers such as `listUsersWithMemberships` can follow.
- Avoid excessively long lines when they harm readability, but do not wrap code arbitrarily.
- Do not use manual whitespace alignment to create columns.
- Use braces and indentation to make control-flow scope obvious.
- Avoid empty loop or conditional bodies that could be mistaken for accidental omissions.
- Do not reformat large unrelated files. Keep formatting changes scoped to touched code.

Do not run broad formatting commands that modify unrelated files without approval.

## Feature implementation rules

Once the plan is clear and approved where needed:

1. Implement in small, coherent steps.
2. Keep each module and function focused on one responsibility.
3. Reuse existing models, middleware, mappers, API helpers, and page patterns when they fit.
4. Keep public contracts and API behavior explicit. New routes belong under `/api/v1` and should be registered in `server/src/app.ts`.
5. Add or update portal and API behavior together when a user-facing change needs both.
6. Do not add comments that merely narrate the code.
7. Avoid unrelated cleanup, renames, formatting churn, or architectural changes.
8. After implementation, review the diff as if you were the reviewer.

Verify with the checks this repo actually has:

- `npm run build` from the repo root
- `npm run lint -w cms-client` after portal changes
- Browser verification for UI, layout, routing, or rendered data

Do not claim checks passed unless you actually ran them. If they cannot be run, state why and identify what remains unverified.

## Final self-review checklist

Before declaring the feature complete, verify:

### Understanding and scope
- [ ] The implementation matches the requested behavior.
- [ ] Assumptions and edge cases were identified; no business rule was invented.
- [ ] Changes are limited to the required scope.

### Names
- [ ] Names reveal intent and use consistent CMS terminology.
- [ ] Names are precise, searchable, and not misleading.
- [ ] No redundant prefixes or cryptic abbreviations were introduced.

### Functions and design
- [ ] Functions have one clear responsibility and a consistent abstraction level.
- [ ] Argument lists are reasonable and no unnecessary flags were added.
- [ ] Queries do not unexpectedly mutate state.
- [ ] Side effects are visible and occur in the appropriate place.
- [ ] Duplication was avoided without introducing artificial abstractions.
- [ ] Error handling is deliberate; exceptions are not swallowed.
- [ ] Guard clauses and return paths make the flow easy to follow.
- [ ] Auth, validation, and public-response mapping follow existing CMS patterns.

### Comments and formatting
- [ ] Code communicates intent without redundant comments.
- [ ] Any comments explain non-obvious intent, constraints, warnings, or required documentation.
- [ ] No commented-out code or stale comments remain.
- [ ] Formatting follows repository conventions and changes are scoped.

### Verification
- [ ] Relevant build, lint, and browser checks were run where possible.
- [ ] The final diff contains no accidental or unrelated changes.
- [ ] Remaining risks or unverified behavior are stated clearly.

## Expected response format before coding

At the start of a feature task, respond with:

1. **Understanding:** What the feature should do.
2. **Existing flow:** Relevant code and patterns found in the repository.
3. **Proposed changes:** Files and their responsibilities.
4. **Clean Code checks:** Any naming, function-size/responsibility, side-effect, comment, or formatting concerns.
5. **Verification:** Checks and scenarios to cover.
6. **Questions/assumptions:** Only genuine blockers or assumptions that need confirmation.

Do not start editing implementation files until this brief analysis is complete. If the task is trivial and the existing pattern is obvious, keep the analysis proportionate; do not create unnecessary ceremony.
