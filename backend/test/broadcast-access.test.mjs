// Run with node --test backend/test/broadcast-access.test.mjs
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
const path = new URL("../worker.js", import.meta.url);
const source = (await readFile(path, "utf8")).replace(/from "(\.\/[^"]+\.mjs)"/g,
  (_, rel) => 'from "' + new URL(rel, path).href + '"');
const hooks = "export {isBillingAccessActive, hasLocalTestSubscriptionGrant, getBroadcastAllowance, getOwnedBroadcastOrganization, getBroadcastSilenceDeadline};";
const policy = await import("data:text/javascript;base64," + Buffer.from(source + "\n" + hooks).toString("base64"));
const member = { id: 1, room_name: "CHURCH", account_status: "active", billing_status: "canceled",
  broadcast_access_grant: "permanent_unlimited", included_minutes: 1800, used_minutes: 2200 };
function fixture(row) {
  return {TRANSLATIONS_DB: {prepare(sql) {
    return { bind() { return {first: async () => sql.includes("ministry_campuses") ? null : row}; } };
  }}};
}
test("permanent grants survive canceled test billing without bypassing ownership or suspension", async () => {
  const env = fixture(member);
  assert.equal((await policy.getOwnedBroadcastOrganization(env, "user", "CHURCH")).room, "CHURCH");
  await assert.rejects(policy.getOwnedBroadcastOrganization(env, "user", "OTHER"), /not authorized/);
  await assert.rejects(policy.getOwnedBroadcastOrganization(fixture({...member,account_status:"suspended"}), "user","CHURCH"), /not active/);
  assert.equal(policy.isBillingAccessActive({...member,broadcast_access_grant:""}), false);
  assert.equal(policy.isBillingAccessActive({billing_status:"trialing"}), true);
});
test("time grants remove only the minute cutoff", async () => {
  const active = {started_at: 1000, last_meaningful_audio_at: 500};
  assert.deepEqual(await policy.getBroadcastAllowance(fixture(member),member,active,9999999),
    {remainingSeconds:null,cutoffAt:null});
  assert.equal(policy.getBroadcastSilenceDeadline({no_audio_timeout_minutes:1},active),60500);
  const ordinary = {...member, broadcast_access_grant:"",used_minutes:1799};
  assert.equal((await policy.getBroadcastAllowance(fixture(ordinary),ordinary,active,1000)).remainingSeconds,60);
});
test("only test registrations for granted accounts are exempt from subscription updates", () => {
  const registration = {...member, checkout_session_id:"cs_test_fixture"};
  assert.equal(policy.hasLocalTestSubscriptionGrant(registration),true);
  assert.equal(policy.hasLocalTestSubscriptionGrant({...registration,broadcast_access_grant:""}),false);
  assert.equal(policy.hasLocalTestSubscriptionGrant({...registration,checkout_session_id:"cs_live_fixture"}),false);
});
