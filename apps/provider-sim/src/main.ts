import { createHmac, randomUUID } from "node:crypto";

type Status = "sent" | "delivered" | "failed" | "undelivered";

interface ProviderEvent {
  eventId: string;
  type: "message.received" | "message.queued" | "message.status";
  occurredAt: string;
  data: Record<string, unknown>;
}

interface Delivery {
  event: ProviderEvent;
  signature?: "valid" | "tampered";
  timestampOffsetSeconds?: number;
  rawOverride?: string;
}

const scenarios = [
  "steady",
  "duplicates",
  "out-of-order",
  "bad-signature",
  "stale-timestamp",
  "burst",
  "poison",
  "unknown-number",
  "all",
] as const;

type Scenario = (typeof scenarios)[number];

const targetUrl = process.env.SIM_TARGET_URL ?? "http://localhost:3000/webhooks/sms";
const secret = process.env.WEBHOOK_SECRET ?? "dev-secret";
const count = Number(process.env.SIM_COUNT ?? 5);
const timeoutMs = 2_000;
const retryDelaysMs = [1_000, 2_000, 4_000];

function clinicNumbers(): string[] {
  const value = process.env.ORG_NUMBERS ?? "org-north:+15550100001,+15550100002;org-south:+15550200001";
  return value
    .split(";")
    .flatMap((entry) => (entry.split(":")[1] ?? "").split(","))
    .filter(Boolean);
}

function patientNumber(index: number): string {
  return `+1555019${String(1000 + index).slice(-4)}`;
}

function eventId(): string {
  return `evt_${randomUUID()}`;
}

function messageId(): string {
  return `msg_${randomUUID()}`;
}

function at(base: number, offsetSeconds: number): string {
  return new Date(base + offsetSeconds * 1_000).toISOString();
}

function sign(raw: string, timestamp: number): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

function serialise(event: ProviderEvent): string {
  const ordered = {
    type: event.type,
    data: event.data,
    occurredAt: event.occurredAt,
    eventId: event.eventId,
  };
  return JSON.stringify(ordered, null, 2);
}

function inbound(base: number, index: number, to: string): ProviderEvent {
  return {
    eventId: eventId(),
    type: "message.received",
    occurredAt: at(base, index),
    data: { messageId: messageId(), from: patientNumber(index), to, body: `Reply ${index}: see you Tuesday` },
  };
}

function outboundLifecycle(base: number, index: number, from: string, final: Status): ProviderEvent[] {
  const id = messageId();
  const queued: ProviderEvent = {
    eventId: eventId(),
    type: "message.queued",
    occurredAt: at(base, index),
    data: { messageId: id, from, to: patientNumber(index), body: `Reminder ${index}: appointment tomorrow at 10:00` },
  };
  const sent: ProviderEvent = {
    eventId: eventId(),
    type: "message.status",
    occurredAt: at(base, index + 1),
    data: { messageId: id, status: "sent" },
  };
  const last: ProviderEvent = {
    eventId: eventId(),
    type: "message.status",
    occurredAt: at(base, index + 2),
    data: final === "failed" || final === "undelivered" ? { messageId: id, status: final, errorCode: "30005" } : { messageId: id, status: final },
  };
  return [queued, sent, last];
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function build(scenario: Exclude<Scenario, "all">): { deliveries: Delivery[]; concurrent: boolean } {
  const base = Date.now();
  const numbers = clinicNumbers();
  const line = (index: number) => numbers[index % numbers.length];
  const steadyEvents = Array.from({ length: count }, (_, i) => [
    inbound(base, i * 10, line(i)),
    ...outboundLifecycle(base, i * 10 + 3, line(i), i % 4 === 3 ? "failed" : "delivered"),
  ]).flat();

  switch (scenario) {
    case "steady":
      return { deliveries: steadyEvents.map((event) => ({ event })), concurrent: false };
    case "duplicates":
      return { deliveries: steadyEvents.flatMap((event) => [{ event }, { event }]), concurrent: false };
    case "out-of-order":
      return {
        deliveries: Array.from({ length: count }, (_, i) => shuffle(outboundLifecycle(base, i * 10, line(i), "delivered")))
          .flat()
          .map((event) => ({ event })),
        concurrent: false,
      };
    case "bad-signature":
      return { deliveries: steadyEvents.slice(0, count).map((event) => ({ event, signature: "tampered" })), concurrent: false };
    case "stale-timestamp":
      return { deliveries: steadyEvents.slice(0, count).map((event) => ({ event, timestampOffsetSeconds: -900 })), concurrent: false };
    case "burst":
      return {
        deliveries: Array.from({ length: count * 100 }, (_, i) => ({ event: inbound(base, i, line(i)) })),
        concurrent: true,
      };
    case "poison":
      return {
        deliveries: [
          { event: inbound(base, 0, line(0)) },
          { event: { eventId: eventId(), type: "message.status", occurredAt: at(base, 1), data: { status: "delivered" } } },
          { event: { eventId: eventId(), type: "message.received", occurredAt: at(base, 2), data: { messageId: messageId(), from: 12345, to: line(1), body: null } } },
          { event: inbound(base, 3, line(2)), rawOverride: "{\"eventId\": \"evt_truncated\", \"type\": \"message.rec" },
          { event: inbound(base, 4, line(0)) },
        ],
        concurrent: false,
      };
    case "unknown-number":
      return { deliveries: [{ event: inbound(base, 0, "+15559990000") }, { event: inbound(base, 1, line(0)) }], concurrent: false };
  }
}

async function attempt(raw: string, header: string): Promise<{ status: number | "timeout" | "error"; elapsedMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(targetUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "x-sim-signature": header },
      body: raw,
      signal: controller.signal,
    });
    return { status: response.status, elapsedMs: Date.now() - started };
  } catch (error) {
    return { status: controller.signal.aborted ? "timeout" : "error", elapsedMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

async function deliver(delivery: Delivery): Promise<string> {
  const raw = delivery.rawOverride ?? serialise(delivery.event);
  const timestamp = Math.floor(Date.now() / 1_000) + (delivery.timestampOffsetSeconds ?? 0);
  const valid = sign(raw, timestamp);
  const header = delivery.signature === "tampered" ? valid.replace(/.$/, (c) => (c === "0" ? "1" : "0")) : valid;
  const outcomes: string[] = [];
  for (let tryNumber = 0; tryNumber <= retryDelaysMs.length; tryNumber += 1) {
    const result = await attempt(raw, header);
    outcomes.push(`${result.status} in ${result.elapsedMs}ms`);
    if (typeof result.status === "number" && result.status >= 200 && result.status < 300) {
      break;
    }
    if (typeof result.status === "number" && result.status >= 400 && result.status < 500) {
      break;
    }
    if (tryNumber < retryDelaysMs.length) {
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[tryNumber]));
    }
  }
  return `${delivery.event.eventId} ${delivery.event.type} -> ${outcomes.join(", ")}`;
}

async function run(scenario: Exclude<Scenario, "all">): Promise<void> {
  const { deliveries, concurrent } = build(scenario);
  console.log(`\n== ${scenario}: ${deliveries.length} deliveries to ${targetUrl}`);
  const lines = concurrent
    ? await Promise.all(deliveries.map(deliver))
    : await deliveries.reduce<Promise<string[]>>(async (previous, delivery) => [...(await previous), await deliver(delivery)], Promise.resolve([]));
  for (const line of lines) {
    console.log(line);
  }
}

async function main(): Promise<void> {
  const requested = (process.argv[2] ?? process.env.SIM_SCENARIO ?? "steady") as Scenario;
  if (!scenarios.includes(requested)) {
    console.error(`Unknown scenario "${requested}". Use one of: ${scenarios.join(", ")}`);
    process.exit(1);
  }
  const list = requested === "all" ? scenarios.filter((s): s is Exclude<Scenario, "all"> => s !== "all") : [requested];
  for (const scenario of list) {
    await run(scenario);
  }
}

void main();
