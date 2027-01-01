import test from "node:test";
import assert from "node:assert/strict";
import { loadIssue, describeError } from "./jira.mjs";
import { analyzeLinks, suggestNextStep, ownerOf } from "./insights.mjs";

const ok = (data) => ({ ok: true, json: async () => data });
const issue = (key, category = "new", assignee = null) => ({
  key, fields: { summary: key, status: { statusCategory: { key: category } }, assignee },
});
const type = { inward: "is blocked by", outward: "blocks" };
const inward = (key) => ({ type, inwardIssue: { key } });
const root = (links) => ok({ ...issue("APP-1"), fields: { assignee: null, issuelinks: links } });
const analyze = (data) => analyzeLinks(data.links, data.total, data.missingLinks);

test("reads Jira v3 with GET, preserves direction and looks up each key once", async () => {
  const calls = [];
  const data = await loadIssue(async (url, options) => {
    assert.deepEqual(options, { method: "GET" });
    calls.push(url);
    if (calls.length === 1) return root([inward("APP-2"), { type, outwardIssue: { key: "APP-2" } }]);
    return ok(issue("APP-2", "indeterminate", { displayName: "Sam" }));
  }, "A/B ?");
  assert.deepEqual(calls, [
    "/rest/api/3/issue/A%2FB%20%3F?fields=summary,status,assignee,issuelinks",
    "/rest/api/3/issue/APP-2?fields=summary,status,assignee",
  ]);
  assert.deepEqual(data.links.map(l => l.relation), ["is blocked by", "blocks"]);
  assert.equal(analyze(data).blockers.length, 1);
  assert.match(suggestNextStep(data.issue, analyze(data)), /Sam.*APP-2/);
});

test("a failed lookup discards embedded details and keeps other blockers", async () => {
  const hidden = { type, inwardIssue: { key: "APP-8", fields: { summary: "stale" } } };
  const data = await loadIssue(async url => {
    if (url.includes("issuelinks")) return root([hidden, inward("APP-3")]);
    if (url.includes("APP-8")) return { ok: false, status: 403 };
    return ok(issue("APP-3"));
  }, "APP-1");
  assert.doesNotMatch(JSON.stringify(data), /stale|APP-8/);
  assert.equal(analyze(data).uncertain, 1);
  assert.match(suggestNextStep(data.issue, analyze(data)), /owner.*APP-3/);
});

test("caps reads at 20 and runs no more than four at once", async () => {
  let reads = 0, active = 0, peak = 0;
  const data = await loadIssue(async url => {
    if (url.includes("issuelinks")) return root(Array.from({ length: 23 }, (_, i) => inward("TASK-" + i)));
    reads++;
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return ok(issue("TASK-" + reads, "done"));
  }, "APP-1");
  assert.equal(reads, 20);
  assert.equal(peak, 4);
  assert.equal(analyze(data).truncated, 3);
  assert.match(suggestNextStep(data.issue, analyze(data)), /unseen/);
});

test("no links and a missing link field lead to different guidance", async () => {
  const empty = await loadIssue(async () => root([]), "APP-1");
  const missing = await loadIssue(async () => root(undefined), "APP-1");
  assert.match(suggestNextStep(empty.issue, analyze(empty)), /Assign/);
  assert.match(suggestNextStep(missing.issue, analyze(missing)), /unavailable/);
});

test("malformed links and unknown categories stay unclassified", async () => {
  const data = await loadIssue(async url => url.includes("issuelinks")
    ? root([null, {}, { inwardIssue: { key: "A" } }, inward("B")])
    : ok(issue("B", "undefined")), "APP-1");
  assert.equal(analyze(data).uncertain, 4);
  assert.equal(analyze(data).blockers.length, 0);
});

test("matches the full label, ignoring surrounding spaces and capitalization", () => {
  const links = ["  Is Blocked By ", "is blocked by design", "blocks", "relates to"].map(
    relation => ({ relation, issue: issue("APP-2") }));
  assert.deepEqual(analyzeLinks(links).blockers, [links[0]]);
});

test("refresh reads the new status and clears the resolved blocker", async () => {
  let category = "new";
  const request = async url => url.includes("issuelinks") ? root([inward("APP-2")]) : ok(issue("APP-2", category));
  assert.equal(analyze(await loadIssue(request, "APP-1")).blockers.length, 1);
  category = "done";
  assert.equal(analyze(await loadIssue(request, "APP-1")).blockers.length, 0);
});

test("a navigation change stops the next batch", async () => {
  let count = 0;
  await loadIssue(async url => {
    if (url.includes("issuelinks")) return root(Array.from({length: 9}, (_, i) => inward("TASK-" + i)));
    count++;
    return ok(issue("TASK-" + count));
  }, "APP-1", () => count === 0);
  assert.equal(count, 4);
});

test("an inaccessible current issue rejects with safe retry guidance", async () => {
  await assert.rejects(loadIssue(async () => ({ ok: false, status: 404 }), "APP-1"),
    err => /access/.test(describeError(err)));
  assert.match(describeError({status: 429}), /Wait/);
  assert.doesNotMatch(describeError(new Error("sensitive")), /sensitive/);
});

test("missing owner, known unassigned and completed items are distinct", () => {
  const unknown = {key: "APP-1", fields: {}};
  assert.equal(ownerOf(unknown), "Owner unavailable");
  assert.equal(ownerOf(issue("APP-1")), "Unassigned");
  assert.match(suggestNextStep(unknown, analyzeLinks([])), /Check who/);
  assert.match(suggestNextStep(issue("APP-1", "done"), analyzeLinks([])), /marked done/);
});

test("a linked 429 stops subsequent new requests and reports incomplete coverage", async () => {
  let reads = 0;
  const data = await loadIssue(async url => {
    if (url.includes("issuelinks")) return root(Array.from({length:9}, (_,i)=>inward("SUB-" + i)));
    reads++;
    if (url.includes("SUB-0?")) return {ok:false, status:429};
    return ok(issue("SUB-" + (reads - 1), "done"));
  }, "APP-1");
  assert.equal(reads,4);
  assert.equal(data.throttled,true);
  assert.equal(data.links.length,9);
  assert.equal(analyze(data).uncertain,6);
  assert.match(suggestNextStep(data.issue,analyze(data)), /unseen/);
});
test("invalid current payloads cannot turn into an empty link list", async () => {
  for (const value of [null, {key:" ",fields:{}}, {key:"A-1",fields:[]}, {key:2,fields:{}}]) {
    await assert.rejects(loadIssue(async()=>ok(value),"A-1"), /Incomplete/);
  }
});
test("duplicate failures are cached only for one refresh", async () => {
  let count=0;
  const request=async url=>{
    if (url.includes("issuelinks")) return root([inward("SUB-2"),inward("SUB-2")]);
    if (++count === 1) throw Error("network unavailable");
    return ok(issue("SUB-2"));
  };
  assert.equal(analyze(await loadIssue(request,"APP-1")).uncertain,2);
  assert.equal(count,1);
  assert.equal(analyze(await loadIssue(request,"APP-1")).blockers.length,2);
  assert.equal(count,2);
});
