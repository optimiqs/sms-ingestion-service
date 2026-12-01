# SMS ingestion service

| | |
| -- | -- |
| **Timeline** | 10 working days |
| **Stack** | TypeScript, NestJS, GraphQL, WebSockets, NATS, PostgreSQL, Drizzle, Docker Compose |
| **Interface** | No UI. You show everything with Postman and the provider simulator |

## The problem in one paragraph

Clinics text their patients through an SMS provider (a company like Twilio). Whenever something happens to a message, the provider calls our server with an HTTP request called a **webhook**: "a patient replied", "your reminder was sent", "your reminder was delivered", "your reminder failed". Your job is to build the service that receives these webhooks, saves them correctly, and lets clinic staff see their messages and live status changes.

## Why this is harder than it sounds

The provider is not tidy, and your service must still get everything right:

| What the provider does | What your service must do |
| -- | -- |
| Sends the same event twice (it retries when it is unsure we got it) | Save and count it once |
| Sends events in the wrong order ("delivered" arrives before "sent") | Still end with the correct final status |
| Sends broken or incomplete events | Reject them and keep a record of why |
| Sends hundreds of events at once | Answer every one within 2 seconds and lose none |
| Sends events for a phone number that belongs to no clinic | Keep a record of it and report it, never drop it silently |

## Words used in this document

| Word | Meaning here |
| -- | -- |
| **Webhook** | An HTTP `POST` the provider sends to `/webhooks/sms` when something happens |
| **Event** | One webhook body. It has an `eventId`, a `type`, an `occurredAt` time and some `data` |
| **Organisation** | One clinic. Each has its own phone numbers and its own API key |
| **Clinic number** | A phone number that belongs to an organisation. `ORG_NUMBERS` in `.env` says which number belongs to which organisation |
| **Acknowledge** | Answer the provider with a `2xx` response, meaning "got it, don't send it again" |
| **Dead letter** | An event that could not be processed, even after retries. It is stored with the reason so someone can look at it and replay it |
| **NATS / JetStream** | The message bus between the two servers. JetStream is the part of NATS that stores messages until the receiver confirms it handled them |

## The two servers

- **Server A is public.** It receives the webhooks and serves the GraphQL API for clinic staff.
- **Server B is private.** It does the processing and writes to the database. It has no HTTP port at all; it only talks to Server A through NATS.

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

## What an event looks like

There are three event types. Their schemas are in `libs/contracts/src/events.ts`.

```json
{
  "eventId": "evt_8f1c…",
  "type": "message.received",
  "occurredAt": "2026-12-01T10:00:00.000Z",
  "data": { "messageId": "msg_42a…", "from": "+15550191000", "to": "+15550100001", "body": "See you Tuesday" }
}
```

| Type | Meaning | Clinic number is in |
| -- | -- | -- |
| `message.received` | A patient texted the clinic | `data.to` |
| `message.queued` | The clinic sent a text; the provider accepted it | `data.from` |
| `message.status` | A text the clinic sent changed status: `sent`, `delivered`, `failed` or `undelivered` | No number: match it to its message by `messageId` |

A text the clinic sends moves through statuses in this order: `queued` → `sent` → `delivered`, `failed` or `undelivered`. It never moves backwards.

## Getting started

1. Clone this repository. Work on branches and open pull requests into `main`.
2. Copy `.env.example` to `.env` and replace every `replace-me` value.
3. Run `docker compose up --build`. Server A starts on `http://localhost:3000`:
   - webhooks arrive at `/webhooks/sms`
   - GraphQL and WebSockets are at `/graphql`
4. For local development, run `pnpm install`, then `pnpm build`.

## What is already here

The service starts and runs end to end, but most features answer "Not Implemented". The existing code is a quick first draft. It is yours now: change anything that needs changing, and write down what you changed and why in `docs/DESIGN.md`.

| Path | What it is |
| -- | -- |
| `apps/server-a` | Public server: webhook endpoint, GraphQL, WebSockets |
| `apps/server-b` | Private processing server, NATS only |
| `apps/provider-sim` | The SMS provider simulator. Treat it as someone else's system: do not change it |
| `libs/contracts` | Event schemas and NATS subject names |
| `libs/nats` | Helpers to connect to NATS and send requests |
| `postman` | Postman collection and local environment |
| `docs/DESIGN.md` | Your design notes |

## The provider simulator

The simulator plays the SMS provider. Each scenario sends a different kind of trouble at Server A.

| Scenario | What it sends | What should happen |
| -- | -- | -- |
| `steady` | Normal traffic: patient replies, and clinic texts moving through their statuses in order | Everything is saved with the right status |
| `duplicates` | Every event twice | Each event is saved and counted once |
| `out-of-order` | Each clinic text's events in a random order | Each text still ends with the right final status |
| `bad-signature` | Events whose signature does not match | Rejected; the provider does not retry them |
| `stale-timestamp` | Correctly signed events with a timestamp 15 minutes old | Rejected; the provider does not retry them |
| `burst` | Hundreds of events at the same time | Every one acknowledged within 2 seconds, none lost |
| `poison` | Broken events mixed with good ones | Good ones processed; broken ones recorded with the reason |
| `unknown-number` | One text to `+15559990000`, which belongs to no clinic, and one normal text | The unknown one is recorded and reported; the normal one is processed |
| `all` | Every scenario, one after another | |

Run a scenario with Docker:

```bash
docker compose run --rm -e SIM_SCENARIO=duplicates provider-sim
```

Or locally with `pnpm sim duplicates`. Set `SIM_COUNT` to change how many conversations a scenario uses (default 5).

**How the provider retries.** It waits at most 2 seconds for an answer. If it gets no answer, or a `5xx` response, it sends the same event again, up to three more times, after 1, 2 and 4 seconds. It never retries after a `4xx` response. So your response code tells the provider whether to try again.

## Requirements

### 1. Receiving webhooks (Server A)

Every request has a header that proves it came from the provider:

```
x-sim-signature: t=<unix seconds>,v1=<hex>
```

`v1` is an HMAC-SHA256 of the text `<t>.<raw request body>`, using `WEBHOOK_SECRET` as the key. To check it, compute the same value yourself and compare.

- [ ] Check the signature against the exact bytes received, not against re-serialised JSON, and compare in constant time
- [ ] Reject requests whose timestamp is more than 5 minutes old
- [ ] Acknowledge every valid request within 2 seconds, including during a burst
- [ ] Never lose an event you acknowledged, even if Server A or Server B restarts
- [ ] Use response codes that tell the provider correctly whether to retry
- [ ] Work out which organisation each event belongs to from the clinic number and `ORG_NUMBERS`. An event for an unknown number is recorded and reported, never dropped silently

### 2. Processing (Server B)

- [ ] An event that arrives more than once is processed once
- [ ] A status event can arrive before its message, or before an earlier status. The final status is still right
- [ ] A message's status history is sorted by `occurredAt`, and its current status never moves backwards
- [ ] Broken events are rejected and recorded with the reason
- [ ] When processing fails, retry with increasing delays. After the last attempt, move the event to dead letters
- [ ] Everything above stays correct with two copies of Server B running at the same time

### 3. API for clinic staff (Server A, GraphQL)

The starting schema is in `apps/server-a/schema.graphql`. You may extend it; write down why in `docs/DESIGN.md`.

- [ ] Each organisation logs in with its API key from `ORG_API_KEYS` and sees only its own data
- [ ] Queries `messages`, `message` and `deadLetters`, with pagination
- [ ] Mutation `replayDeadLetter`: runs the event through normal processing again, without creating duplicates
- [ ] Subscription `messageStatusChanged` over WebSocket (`graphql-transport-ws`), showing only the organisation's own messages

### 4. NATS

- [ ] Events go from Server A to Server B through JetStream, which confirms each one and sends it again if it is not confirmed
- [ ] Both servers validate every payload they receive
- [ ] Each server has its own NATS login, allowed only the subjects it needs. No anonymous access
- [ ] `docs/DESIGN.md` lists every subject and its payload

### 5. Data

- [ ] Database migrations run automatically as part of `docker compose up`
- [ ] The database stores the raw events, the messages, each message's status history, and the dead letters

### 6. Isolation and operations

- [ ] Only Server A can be reached from outside Docker
- [ ] `/health` reports the real state of NATS, the database and Server B
- [ ] Every log line about an event includes its event ID. Message text and phone numbers never appear in logs
- [ ] Metrics: events received, processed, duplicates, dead-lettered, and processing lag (how far behind processing is)

## Postman

Extend the collection in `postman/` so anyone on the team can run the whole demo from it:

- [ ] An environment with the URLs and credentials, filled in by scripts where possible
- [ ] A request for every query, mutation and endpoint you built
- [ ] A WebSocket request for every subscription you built
- [ ] Requests that show the failure cases

## Demo

1. Run `docker compose up`
2. Run `steady`, then show the messages and their status history through GraphQL
3. Run `duplicates` and `out-of-order`. Show that nothing is duplicated and every final status is right
4. Run `bad-signature` and `stale-timestamp`. Show they were rejected and not retried
5. Start `burst`, restart Server B while it runs, and show every acknowledged event was processed once
6. Run `poison`. Show the dead letters, replay one, and show the result
7. Run `unknown-number`. Show where the unknown event was recorded
8. Show that one organisation cannot see the other's messages
9. Show the metrics, and follow one event through the logs by its event ID

## Milestones

| When | What |
| -- | -- |
| Day 1 | Kickoff call. Bring your questions about the requirements |
| Every working day | A short written update: done, next, blocked |
| Day 5 | Mid-point review of `docs/DESIGN.md` and progress |
| Day 10 | Demo to the team and code walkthrough |

## What you hand in

- [ ] Pull requests merged into `main` as you go
- [ ] `docs/DESIGN.md`: decisions, assumptions, NATS subjects, data model, and what you changed in the starter code
- [ ] A short section in `docs/DESIGN.md` on how you checked that your work is correct
- [ ] The Postman collection and environment
- [ ] No secrets in the repository

## Definition of done

- Every checklist item above is complete and shown in the demo
- `docs/DESIGN.md` explains the design and its trade-offs
- The work is verified, and the design notes say how
- Any known security or reliability gap is written down, not hidden

## Tools

Use the tools you normally use, including AI assistants. You own every line you merge and should be able to explain any part of it.

## Working agreements

- Use made-up data only. Never real patient numbers or messages.
- Post questions and daily updates on the Linear issue.
- If a requirement is unclear, ask. If you cannot wait for the answer, make a choice and write your assumption in `docs/DESIGN.md`.
