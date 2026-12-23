import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHandoff } from '../skills/feature-spec/scripts/lib/handoff.mjs';
import { loadExample } from './helpers.mjs';

test('capability handoff lists changes, criteria, scenarios and blockers', () => {
  const md = buildHandoff(loadExample('room-booking-conflicts'), { capabilityId: 'C2', specPath: 'docs/specs/room-booking-conflicts/spec.json' });
  assert.match(md, /^# Implementation handoff: Room booking conflicts/);
  assert.match(md, /## Capability C2: Clash warning before save/);
  assert.match(md, /`\+` \*\*useConflicts\*\*/);
  assert.match(md, /\*\*AC-2\*\*/);
  assert.match(md, /- Preconditions\n\s+- Room Orion is busy/);
  assert.match(md, /## Open questions that block this scope/);
  assert.match(md, /\*\*Q-2\*\*/); // affects use-conflicts, a C2 node
  assert.doesNotMatch(md, /## Capability C1/);
  assert.doesNotMatch(md, /Module/);
  assert.match(md, /superpowers:writing-plans/);
});

test('full handoff lists confirmed criteria without a capability', () => {
  const md = buildHandoff(loadExample('room-booking-conflicts'));
  assert.match(md, /## Confirmed criteria without a capability/);
  assert.match(md, /! \*\*AC-7\*\*/);
});

test('undecided outcomes stay undecided', () => {
  const md = buildHandoff(loadExample('webhook-retries'));
  assert.ok(!md.includes('S-4')); // AC-6 is in no capability, so its scenario is not in scope
  const md2 = buildHandoff(loadExample('price-import'));
  assert.match(md2, /- Expected behavior\n\s+- \? not decided/);
});

test('unknown capability is an error', () => {
  assert.throws(() => buildHandoff(loadExample('webhook-retries'), { capabilityId: 'C9' }), /unknown capability "C9"/);
});

test('handoff is deterministic', () => {
  const s = loadExample('webhook-retries');
  assert.equal(buildHandoff(s), buildHandoff(s));
});

test('handoff lists options and marks the recommendation as not approved', () => {
  const md = buildHandoff(loadExample('room-booking-conflicts'), { specPath: 'x' });
  assert.match(md, /Option: Same room only — Simpler dialog\. Fewer choices\. \(recommended: The banner stays short in v1\.; not approved\)/);
  assert.match(md, /Option: Other rooms too — Same floor and capacity\. More choices\./);
});

test('handoff lists the consequence of each option', () => {
  const spec = loadExample('room-booking-conflicts');
  delete spec.capabilities;
  for (const d of spec.discovery || []) delete d.capabilities;
  for (const n of spec.architecture.nodes) delete n.impl?.capabilities;
  const md = buildHandoff(spec, { specPath: 'x' });
  assert.match(md, /Option: Book free weeks only — 3 bookings are made\.\n    - Weeks 1, 2 and 4 are booked\./);
});
