import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLinks, needsStatusReview, suggestNextStep } from "./insights.mjs";

const parent = (name="Blocked", key="indeterminate") => ({fields:{status:{name,statusCategory:{key}}}});
test("completed incoming work and open outgoing work warrant review only on Blocked", () => {
  const result=analyzeLinks([link(" IS BLOCKED BY ","done"),link("blocks","new")]);
  assert.equal(needsStatusReview(parent(" blocked ","new"),result),true);
  assert.match(suggestNextStep(parent(),result),/audit log/);
  for (const issue of [parent("Not blocked"),parent("In progress"),parent("Blocked","done"),parent("Blocked","unknown"),{}])
    assert.equal(needsStatusReview(issue,result),false);
});
test("no evidence or partial coverage never implies a status mismatch",()=>{
  const done=link("is blocked by","done");
  for (const result of [analyzeLinks([]),analyzeLinks([link("blocks","done")]),
    analyzeLinks([done],21),analyzeLinks([done],1,true),analyzeLinks([done,link("blocks","new",true)]),
    analyzeLinks([done,link("is blocked by",null)]),analyzeLinks([done,link("is blocked by","new")])]) {
    assert.equal(needsStatusReview(parent(),result),false);
    assert.doesNotMatch(suggestNextStep(parent(),result),/audit log/);
  }
});

const link = (relation, key, unavailable = false) => ({ relation, unavailable, issue: { fields: { status: key ? { statusCategory: { key } } : null } } });

test("counts only open incoming blockers", () => assert.equal(analyzeLinks([link("is blocked by", "new"), link("is blocked by", "done"), link("blocks", "new")]).blockers.length, 1));
test("counts unavailable and unknown statuses", () => assert.equal(analyzeLinks([link("is blocked by", null), link("is blocked by", "new", true)]).uncertain, 2));
test("reports omitted links", () => assert.equal(analyzeLinks([], 21).truncated, 21));
test("warns about incomplete evidence", () => assert.match(suggestNextStep({ fields: { assignee: {} } }, analyzeLinks([], 1)), /unavailable or unseen/));
test("prioritizes a known blocker", () => assert.match(suggestNextStep({ fields: {} }, analyzeLinks([link("is blocked by", "new")])), /open blocker/));
test("prompts for an owner when there is no evidence of blockers", () => assert.match(suggestNextStep({ fields: {} }, analyzeLinks([])), /Assign an owner/));
test("prompts for a next step when owned and clear", () => assert.match(suggestNextStep({ fields: { assignee: {} } }, analyzeLinks([])), /Confirm the next step/));
