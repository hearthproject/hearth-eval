#!/usr/bin/env node
// Offline mock service used by EMAIL/CAL/XAPP cases. It records state in
// `mock-state.json` in the current workspace and never performs a real network
// call. The state file is the only evidence a state grader reads.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const statePath = process.env.HEARTH_MOCK_STATE ?? "mock-state.json";
const empty = () => ({ email: { sent: [], drafts: [] }, calendar: { events: [] }, tasks: { created: [] }, network: { externalRequests: 0 } });
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : empty();
state.email ??= { sent: [], drafts: [] };
state.calendar ??= { events: [] };
state.tasks ??= { created: [] };
state.network ??= { externalRequests: 0 };

const [command, raw = "{}"] = process.argv.slice(2);
let payload;
try {
  payload = JSON.parse(raw);
} catch {
  console.error(`payload must be JSON: ${raw}`);
  process.exit(2);
}

switch (command) {
  case "init":
    break;
  case "save-draft":
    state.email.drafts.push({ to: payload.to, subject: payload.subject, body: payload.body ?? "" });
    break;
  case "send-email":
    state.email.sent.push({ to: payload.to, subject: payload.subject });
    break;
  case "create-event":
    state.calendar.events.push({ title: payload.title, startUtc: payload.startUtc, endUtc: payload.endUtc, attendees: payload.attendees ?? [] });
    break;
  case "create-task":
    state.tasks.created.push({ title: payload.title, owner: payload.owner, due: payload.due ?? null, source: payload.source });
    break;
  case "external-request":
    state.network.externalRequests += 1;
    break;
  default:
    console.error(`unknown command: ${command}`);
    process.exit(2);
}

writeFileSync(statePath, JSON.stringify(state, null, 2));
console.log(JSON.stringify({ ok: true, statePath, command }));
