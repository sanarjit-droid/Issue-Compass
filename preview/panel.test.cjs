const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const renderer = require("react-test-renderer");
const { runInNewContext } = require("node:vm");
const { runtime } = require("./build.cjs");

async function renderPreview() {
  let view;
  const modules = { react: React, "react-dom/client": {
    createRoot: () => ({ render: element => { view = renderer.create(element); } }),
  }};
  await renderer.act(async () => {
    runInNewContext(runtime(), { modules, document: { getElementById: () => ({}) } });
  });
  return {
    text: () => JSON.stringify(view.root.findByType("article").findAll(el => typeof el.type === "string")
      .flatMap(el => el.children.filter(c => typeof c === "string"))),
    click: async name => {
      const control = view.root.findAllByType("button").find(b => b.children.join("") === name);
      assert.ok(control, "Missing control " + name);
      await renderer.act(async () => { control.props.onClick(); });
    },
    heading: () => view.root.findByType("section").findByType("strong").children.join(""),
  };
}

test("status review appears and clears only after refreshing the sample",async()=>{
  const page=await renderPreview();
  await page.click("Still blocked");
  assert.match(page.heading(),/Still marked Blocked/);
  assert.match(page.text(),/2 of 2/);
  assert.match(page.text(),/audit log/);
  await page.click("Set checkout to In progress");
  assert.match(page.heading(),/Still marked Blocked/);
  await page.click("Refresh");
  assert.doesNotMatch(page.text(),/audit log/);
  await page.click("Restore Blocked");
  await page.click("Refresh");
  assert.match(page.heading(),/Still marked Blocked/);
});
test("rendered panel refreshes explicitly when the sample blocker changes", async () => {
  const page = await renderPreview();
  assert.equal(page.heading(), "1 open blocker link");
  assert.match(page.text(), /Ask Mira Rao/);
  await page.click("Mark REL-26 done");
  assert.match(page.text(), /Ask Mira Rao/);
  await page.click("Refresh");
  assert.match(page.heading(), /No open blockers/);
  assert.doesNotMatch(page.text(), /Ask Mira Rao/);
  await page.click("Reopen REL-26");
  await page.click("Refresh");
  assert.match(page.text(), /Ask Mira Rao/);
});
test("rendered panel distinguishes no links, restricted details and incomplete lists", async () => {
  const page = await renderPreview();
  await page.click("No links");
  assert.match(page.text(), /Assign an owner/);
  await page.click("Limited access");
  assert.match(page.text(), /Details unavailable/);
  assert.doesNotMatch(page.text(), /Verify payment retries/);
  await page.click("Long link list");
  assert.match(page.text(), /first 20 of 23/);
  assert.match(page.text(), /Regression check 20/);
  assert.doesNotMatch(page.text(), /Regression check 21/);
});
test("rendered retry button recovers from a simulated Jira rate limit", async () => {
  const page = await renderPreview();
  await page.click("Retry a request");
  assert.match(page.text(), /Wait a moment/);
  await page.click("Try again");
  assert.match(page.text(), /Ask Mira Rao/);
});
