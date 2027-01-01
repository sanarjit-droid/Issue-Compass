export const LIMIT = 20;
const CONCURRENCY = 4;
const FIELDS = "summary,status,assignee";

async function readIssue(request, key, includeLinks = false) {
  const path = "/rest/api/3/issue/" + encodeURIComponent(key);
  const fields = includeLinks ? FIELDS + ",issuelinks" : FIELDS;
  const response = await request(path + "?fields=" + fields, { method: "GET" });
  if (!response.ok) {
    throw Object.assign(new Error("Jira could not return this work item."), { status: response.status });
  }
  const issue = await response.json();
  if (typeof issue?.key !== "string" || !issue.key.trim() || !issue.fields || Array.isArray(issue.fields) || typeof issue.fields !== "object")
    throw new Error("Incomplete Jira response.");
  return issue;
}

export function describeError(error) {
  if ([401, 403, 404].includes(error?.status))
    return "Check that you can open this work item in Jira and have granted app access.";
  if (error?.status === 429) return "Jira is busy. Wait a moment before trying again.";
  return "Could not load this work item. Check your connection and try again.";
}

function parseLink(raw) {
  const inward = raw?.inwardIssue;
  const outward = raw?.outwardIssue;
  if (!!inward === !!outward) return { unavailable: true };
  const relation = inward ? raw.type?.inward : raw.type?.outward;
  const key = (inward || outward)?.key;
  return {
    key: typeof key === "string" && key.trim() ? key : undefined,
    relation: typeof relation === "string" ? relation.trim() : "",
  };
}

export async function loadIssue(request, key, isCurrent = () => true) {
  const issue = await readIssue(request, key, true);
  const { issuelinks: raw, ...fields } = issue.fields;
  const missingLinks = !Array.isArray(raw);
  const selected = missingLinks ? [] : raw.slice(0, LIMIT).map(parseLink);
  const cache = new Map();
  let throttled = false;
  const links = [];
  async function enrich({ key, relation }) {
    if (!key) return { relation, unavailable: true };
    if (!cache.has(key)) {
      if (throttled) return { relation, unavailable: true };
      cache.set(key, readIssue(request, key).catch(error => {
        if (error?.status === 429) throttled = true;
        return null;
      }));
    }
    const linked = await cache.get(key);
    // Never fall back to stale details embedded in the parent after a failed read.
    return linked ? { issue: linked, relation } : { unavailable: true, relation };
  }
  for (let i = 0; i < selected.length && isCurrent(); i += CONCURRENCY) {
    links.push(...await Promise.all(selected.slice(i, i + CONCURRENCY).map(enrich)));
  }
  return { issue: { key: issue.key, fields }, links, missingLinks, throttled, total: missingLinks ? 0 : raw.length };
}

