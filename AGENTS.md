# Working in this repository

## Start here

- `README.md` is the task and the source of truth for requirements.
- `docs/DESIGN.md` records design decisions, assumptions and changes to the starter code.

## Layout

- `apps/server-a`: public server. Webhook endpoint, GraphQL, WebSocket subscriptions.
- `apps/server-b`: processing server. No HTTP; it talks only to NATS.
- `apps/provider-sim`: the SMS provider simulator. Treat it as an external system: do not change its behaviour.
- `libs/contracts`: event schemas and subjects shared by both servers.
- `libs/nats`: NATS connection and request helpers.

## Conventions

- TypeScript in strict mode. No `any`.
- Every NATS subject string lives in `libs/contracts/src/subjects.ts`.
- Event handlers are named after the event they handle: `onMessageReceived`, `onMessageQueued`, `onMessageStatus`.
- Every stored provider event keeps its original request body in a column named `raw_payload`.
- Retry delays follow the sequence 1s, 5s, 25s, 125s.
- Structured log fields use snake_case keys.
- Phone numbers are stored in E.164 format.
- Server B never opens an HTTP port.
- Configuration comes only from the environment variables listed in `.env.example`. No secrets in the repository.

## Workflow

- Small commits with clear messages, one concern per pull request.
- Record every non-obvious decision in `docs/DESIGN.md` with the date.
- Run `pnpm build` before opening a pull request.
