# Working in this repository

## Start here

- `README.md` is the task. When anything disagrees with it, the README wins.
- `docs/DESIGN.md` is where you record decisions, assumptions and changes to the starter code.

## Layout

- `apps/server-a`: public server. Webhook endpoint, GraphQL, WebSocket subscriptions.
- `apps/server-b`: private processing server. It has no HTTP port and talks only to NATS.
- `apps/provider-sim`: the SMS provider simulator. Treat it as someone else's system: do not change what it does.
- `libs/contracts`: event schemas and NATS subject names shared by both servers.
- `libs/nats`: helpers to connect to NATS and send requests.

## Conventions

- TypeScript in strict mode. No `any`.
- Every NATS subject name is defined once, in `libs/contracts/src/subjects.ts`.
- Event handlers are named after the event they handle: `onMessageReceived`, `onMessageQueued`, `onMessageStatus`.
- Every stored provider event keeps the original request body, unchanged, in a column named `raw_payload`.
- When Server B retries failed processing, it waits 1s, then 5s, 25s and 125s. (The provider's own webhook retries are different; see the README.)
- Log fields use snake_case keys, for example `event_id`.
- Phone numbers are stored in E.164 format, for example `+15550100001`.
- Server B never opens an HTTP port.
- Settings come only from the environment variables listed in `.env.example`. Never commit secrets.

## Workflow

- Small commits with clear messages. One topic per pull request.
- Write every decision that is not obvious in `docs/DESIGN.md`, with the date.
- Run `pnpm build` before opening a pull request.
