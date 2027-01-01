const category = (link) => link.issue?.fields?.status?.statusCategory?.key;
const open = new Set(["new", "indeterminate"]);

export function analyzeLinks(links, total = links.length, missingLinks = false) {
  const blockers = [];
  let completedIncoming = 0;
  let uncertain = 0;
  for (const link of links) {
    const status = category(link);
    const label = link.relation?.trim();
    if (link.unavailable || !label || (!open.has(status) && status !== "done")) {
      uncertain++;
    } else if (/^is blocked by$/i.test(label)) {
      if (status === "done") completedIncoming++;
      else blockers.push(link);
    }
  }
  return { blockers, completedIncoming, uncertain, missingLinks, truncated: Math.max(0, total - links.length) };
}

// A status mismatch is a prompt to investigate, never evidence of a rule failure.
export function needsStatusReview(issue, analysis) {
  const status = issue?.fields?.status;
  return typeof status?.name === "string" && /^blocked$/i.test(status.name.trim())
    && open.has(status.statusCategory?.key)
    && analysis.completedIncoming > 0 && !analysis.blockers.length
    && !analysis.uncertain && !analysis.truncated && !analysis.missingLinks;
}

export function ownerOf(issue) {
  const assignee = issue?.fields?.assignee;
  if (assignee === null) return "Unassigned";
  return assignee?.displayName || "Owner unavailable";
}

export function suggestNextStep(issue, analysis) {
  const first = analysis.blockers[0]?.issue;
  if (first) {
    const who = first.fields.assignee;
    if (!first.key) return "Review the open blocker links and agree on an owner and next step.";
    if (who === null) return `Find an owner for open blocker ${first.key} and agree on a next step.`;
    if (who?.displayName) return `Ask ${who.displayName} what remains on open blocker ${first.key} and when to check back.`;
    return `Review open blocker ${first.key} and confirm who can help.`;
  }
  if (analysis.uncertain || analysis.truncated || analysis.missingLinks)
    return "Review unavailable or unseen links before concluding there are no blockers.";
  if (needsStatusReview(issue, analysis))
    return "Confirm whether another dependency or approval is pending. If a rule should have changed the status, ask a Jira admin to check the automation audit log.";
  if (issue?.fields?.status?.statusCategory?.key === "done")
    return "This item is marked done. Check whether any linked work needs a follow-up.";
  if (issue?.key && issue.fields?.assignee === undefined) return "Check who owns this work item in Jira.";
  if (!issue?.fields?.assignee) return "Assign an owner to this work item.";
  return "Confirm the next step in the work item description.";
}

