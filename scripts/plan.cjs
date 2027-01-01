// This helper only prints a plan. It never calls Forge or modifies the manifest.
const fs = require("node:fs");
const path = require("node:path");
const SITE = "example.atlassian.net";
function plan(source) {
  const ids = source.split(/\r?\n/).filter(line => /^\s+id\s*:/.test(line));
  if (ids.length > 1 || (ids.length && !/^\s+id:\s*['"]?ari:cloud:ecosystem::app\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}['"]?\s*$/i.test(ids[0])))
    throw Error("Resolve the ambiguous app ID in the registered working copy.");
  return [
    "Private login and ownership check required. No credentials in chat.",
    ids.length ? "Reuse the registered app ID. Verify ownership in the developer console." :
      "No local ID. Check the developer console first. If genuinely new, obtain approval for one registration.",
    "Run local tests, review both audits and inspect the bundle.",
    "Run authenticated Forge lint for development.",
    "Only after deployment approval: forge deploy -e development",
    "Only after Jira installation approval: forge install --site " + SITE + " --product jira -e development",
    "Run the live checks with test work items in a disposable test project. Record actual results.",
  ];
}
module.exports={plan,SITE};
if (require.main === module) {
  if (process.argv.length > 2) throw Error("This preview accepts no options.");
  console.log(plan(fs.readFileSync(path.join(__dirname,"..","manifest.yml"),"utf8")).join("\n"));
}

