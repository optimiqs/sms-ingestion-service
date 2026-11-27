# SMS ingestion service

| | |
| -- | -- |
| **Timeline** | 10 business days |
| **Stack** | TypeScript, NestJS, GraphQL, WebSockets, NATS, PostgreSQL, Drizzle, Docker Compose |
| **Interface** | None. Everything is shown through Postman and the provider simulator |

## The problem

Clinics send and receive text messages through an SMS provider. The provider reports everything that happens through **webhooks**: a patient's reply arrives, a reminder is queued, sent, delivered or fails.

Real providers are untidy. They retry, so the same event arrives more than once. Events arrive out of order. Some are malformed. Bursts arrive all at once. Build the backend that receives these webhooks, never loses or double-counts one, and gives clinic staff an accurate, live view of their messages.

- **Server A** is public. It receives webhooks and serves the staff API.
- **Server B** is private. It processes events and stores the results. It has no HTTP port and talks to Server A only through NATS.

## Architecture

```mermaid
flowchart LR
  P["SMS provider (simulator)"] -- "signed webhooks" --> A
  O["Clinic staff (Postman)"] -- "GraphQL and WebSocket" --> A
  subgraph PUBLIC["Public"]
    A["Server A: webhooks and API"]
  end
  subgraph PRIVATE["Private"]
    N["NATS"]
    B["Server B: processing"]
    DB[("Database")]
  end
  A <--> N
  N <--> B
  B --- DB
```

## Getting started

1. Clone this repository and work on branches; open pull requests into `main`.
2. Copy `.env.example` to `.env` and replace the placeholder secrets.
3. Run `docker compose up --build`. Server A starts on `http://localhost:3000`; webhooks arrive at `/webhooks/sms`; GraphQL and WebSockets are at `/graphql`.
4. For local development: `pnpm install`, then `pnpm build`.

## Current state

The service runs end to end, but most of the behaviour answers "Not Implemented". The existing code was written quickly as a first pass. You own it now: change what needs changing, and record what you changed and why in `docs/DESIGN.md`.

| Path | Contents |
| -- | -- |
| `apps/server-a` | Public server: webhook endpoint, GraphQL, WebSockets |
| `apps/server-b` | Private processing server, NATS only |
| `apps/provider-sim` | The SMS provider simulator: an external system, do not change it |
| `libs/contracts` | Event schemas and subjects |
| `libs/nats` | NATS connection and request helpers |
| `postman` | Collection and local environment |
| `docs/DESIGN.md` | Your design notes |

## The provider simulator

| Scenario | What the provider does |
| -- | -- |
| `steady` | Inbound messages, and outbound messages moving through their statuses in order |
| `duplicates` | Sends every event twice |
| `out-of-order` | Sends each outbound message's events in random order |
| `bad-signature` | Sends events with a signature that does not match |
| `stale-timestamp` | Sends correctly signed events with an old timestamp |
| `burst` | Sends hundreds of events at once |
| `poison` | Mixes in events that are malformed or incomplete |
| `unknown-number` | Sends a message to a number that belongs to no clinic |
| `all` | Runs every scenario in turn |

Run one with `docker compose run --rm -e SIM_SCENARIO=duplicates provider-sim`, or locally with `pnpm sim duplicates`. `SIM_COUNT` changes how many conversations each scenario uses.

The provider waits at most 2 seconds for a response. On a timeout or a 5xx response it retries the same event up to three more times, after 1, 2 and 4 seconds. It does not retry 4xx responses.

## Requirements

### 1. Receiving webhooks (Server A)

Each request carries `x-sim-signature: t=<unix seconds>,v1=<hex>`, where `v1` is the HMAC-SHA256 of `<t>.<raw request body>` using `WEBHOOK_SECRET`.

- [ ] Signatures are checked against the exact bytes received, in constant time
- [ ] Requests with a timestamp more than 5 minutes old are rejected
- [ ] Every valid request is acknowledged within 2 seconds, including during a burst
- [ ] An acknowledged event is never lost, even if Server A or Server B restarts
- [ ] Response codes tell the provider correctly whether to retry
- [ ] The clinic number is mapped to an organisation using `ORG_NUMBERS`; an unknown number is recorded and reported, not dropped silently

### 2. Processing (Server B)

- [ ] An event delivered more than once is processed once
- [ ] Status events can arrive before the message they belong to, or before earlier statuses; the final status is always right
- [ ] A message's status history is in `occurredAt` order, and its status never moves backwards
- [ ] Malformed events are rejected and recorded with the reason
- [ ] Failed processing is retried with backoff; after the last attempt the event is moved to dead letters
- [ ] Processing stays correct with two Server B instances running

### 3. API for clinic staff (Server A, GraphQL)

The schema is in `apps/server-a/schema.graphql`. You may extend it; record why in `docs/DESIGN.md`.

- [ ] Each organisation authenticates with its API key from `ORG_API_KEYS` and sees only its own data
- [ ] `messages`, `message` and `deadLetters` with pagination
- [ ] `replayDeadLetter` runs the event through the same processing again, without creating duplicates
- [ ] `messageStatusChanged` over WebSocket (`graphql-transport-ws`), scoped to the organisation

### 4. NATS

- [ ] Events travel from Server A to Server B through JetStream, with acknowledgement and redelivery
- [ ] Payloads are validated on both sides
- [ ] Separate credentials for each server, limited to the subjects it needs; no anonymous access
- [ ] `docs/DESIGN.md` lists every subject and its payload

### 5. Data

- [ ] Migrations run as part of `docker compose up`
- [ ] Raw events, messages, status history and dead letters are stored

### 6. Isolation and operations

- [ ] Only Server A is reachable from outside Docker
- [ ] `/health` reports the real state of NATS, the database and Server B
- [ ] Logs carry the event ID; message bodies and phone numbers never appear in logs
- [ ] Metrics: events received, processed, duplicates, dead-lettered, and processing lag

## Postman

Extend the collection in `postman/` so anyone on the team can run the whole demo from it:

- [ ] An environment with the URLs and credentials, set by scripts where possible
- [ ] Requests for every query, mutation and endpoint you built
- [ ] WebSocket requests for every subscription you built
- [ ] Requests that show the failure cases

## Demo

1. `docker compose up`
2. Run `steady`, then show the messages and their status history through GraphQL
3. Run `duplicates` and `out-of-order`; show that nothing is duplicated and every final status is right
4. Run `bad-signature` and `stale-timestamp`; show they were rejected and not retried
5. Start `burst`, restart Server B while it runs, and show every acknowledged event was processed once
6. Run `poison`; show the dead letters, replay one, and show the result
7. Show that one organisation cannot see the other's messages
8. Show the metrics and follow one event through the logs

## Milestones

| When | What |
| -- | -- |
| Day 1 | Kickoff call: bring your questions about the requirements |
| Daily | A short written update: done, next, blocked |
| Day 5 | Mid-point review of `docs/DESIGN.md` and progress |
| Day 10 | Demo to the team and code walkthrough |

## Deliverables

- [ ] Pull requests merged into `main` as you go
- [ ] `docs/DESIGN.md`: decisions, assumptions, NATS subjects, data model, and what you changed in the starter
- [ ] The Postman collection and environment
- [ ] A short note in `docs/DESIGN.md` on how you checked that your work is correct
- [ ] No secrets in the repository

## Definition of done

- Every checklist item above is complete and shown in the demo
- `docs/DESIGN.md` explains the design and its trade-offs
- The work is verified, and the design notes say how
- No known security or reliability gaps are left unrecorded

## Tools

Use the tools you normally use, including AI assistants. You own every line you merge and should be able to explain any part of it.

## Working agreements

- Use made-up data only; never real patient numbers or messages.
- Post questions and daily updates on the Linear issue.
- If a requirement is unclear, ask. If you cannot wait for an answer, choose, and write your assumption in `docs/DESIGN.md`.
