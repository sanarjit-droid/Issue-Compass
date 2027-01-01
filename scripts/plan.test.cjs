const assert = require("node:assert/strict");
const test = require("node:test");
const {plan} = require("./plan.cjs");
test("plan is development only and fixes the Jira hostname", () => {
  const text = plan("app:\n  runtime:\n    name: nodejs22.x").join("\n");
  assert.match(text,/--site example\.atlassian\.net --product jira -e development/);
  assert.doesNotMatch(text,/--demo-site|site provision|production|--no-verify|--force/);
  assert.match(text,/Check the developer console first/);
});
test("existing registration is preserved and ambiguous IDs stop the plan", () => {
  const id="  id: ari:cloud:ecosystem::app/" + require("node:crypto").randomUUID();
  assert.match(plan("app:\n"+id).join("\n"),/Reuse the registered app ID/);
  assert.throws(()=>plan("app:\n"+id+"\n"+id), /ambiguous/);
  assert.throws(()=>plan("app:\n  id: TBD"), /ambiguous/);
});

