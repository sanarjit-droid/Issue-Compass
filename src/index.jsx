import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Box, Button, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Strong,
  Stack, Text, useProductContext,
} from "@forge/react";
import { requestJira } from "@forge/bridge";
import { describeError, loadIssue } from "./jira.mjs";
import { analyzeLinks, needsStatusReview, ownerOf, suggestNextStep } from "./insights.mjs";

function LinkedItem({ link, blocker = false }) {
  const { issue, relation } = link;
  if (link.unavailable)
    return <Text>{(relation || "Linked item") + " · Details unavailable"}</Text>;
  const status = issue.fields.status;
  return (
    <Box padding="space.150" backgroundColor={blocker ? "color.background.warning" : "color.background.neutral"}>
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text><Link href={"/browse/" + encodeURIComponent(issue.key)} openNewTab>{issue.key}</Link></Text>
        <Lozenge appearance={status?.statusCategory?.key === "done" ? "success" : status?.statusCategory?.key === "indeterminate" ? "inprogress" : "default"}>
          {status?.name || "Status unknown"}
        </Lozenge>
        <Text>{relation || "Relationship unknown"}</Text>
      </Inline>
      <Text><Strong>{issue.fields.summary || "Summary unavailable"}</Strong></Text>
      <Text>{"Owner: " + ownerOf(issue)}</Text>
    </Stack>
    </Box>
  );
}

function Panel({ data, reload }) {
  const { issue, links, total, missingLinks } = data;
  const analysis = analyzeLinks(links, total, missingLinks);
  const { blockers, uncertain, truncated } = analysis;
  const others = links.filter((link) => !blockers.includes(link));
  const count = blockers.length;
  const warning = missingLinks || !!uncertain || !!truncated;
  const review = needsStatusReview(issue, analysis);
  const title = review ? "Still marked Blocked. Review the status." : count
    ? count + " open blocker " + (count === 1 ? "link" : "links")
    : warning ? "Incomplete link information" : !total ? "No linked work items are visible" : "No open blockers found in visible links";
  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Heading size="medium">{issue.key + " · " + (issue.fields.summary || "No summary")}</Heading>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Lozenge appearance={issue.fields.status?.statusCategory?.key === "done" ? "success" : "default"}>{issue.fields.status?.name || "Status unknown"}</Lozenge>
          <Text>{"Owner: " + ownerOf(issue)}</Text>
        </Inline>
      </Stack>
      <SectionMessage title={title} appearance={count || warning || review ? "warning" : "information"}>
        {review && <Text>{`Visible “is blocked by” links in the Done category: ${analysis.completedIncoming} of ${analysis.completedIncoming}. This does not confirm an automation failure.`}</Text>}
        <Text><Strong>Next step</Strong></Text>
        <Text>{suggestNextStep(issue, analysis)}</Text>
      </SectionMessage>
      <Inline alignBlock="center" space="space.150" shouldWrap>
        <Button onClick={reload}>Refresh</Button>
        <Text>{missingLinks ? "Link count unavailable" : `${links.length - uncertain} of ${total} links with known status and label`}</Text>
      </Inline>
      {data.throttled && <Text>Jira limited these requests. Wait a moment, then refresh to check the remaining links.</Text>}
      {missingLinks && <Text>Jira did not return the links field. Check access and issue linking.</Text>}
      {truncated > 0 && <Text>{`Showing the first ${links.length} of ${total} links. Review the other ${truncated} in Jira.`}</Text>}
      {uncertain > 0 && <Text>{`Links with unavailable details, relationship or status: ${uncertain}. Review in Jira.`}</Text>}
      {count > 0 && <Heading size="small">Blocking this work</Heading>}
      {blockers.map((link, i) => <LinkedItem key={"blocker-" + i} link={link} blocker />)}
      {others.length > 0 && <Heading size="small">{count ? "Other linked work" : "Linked work"}</Heading>}
      {others.map((link, i) => <LinkedItem key={"link-" + i} link={link} />)}
      <Text>Only open links labelled “is blocked by” count. Check custom or translated labels and any work hidden by permissions.</Text>
    </Stack>
  );
}

function App() {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((n) => n + 1);

  useEffect(() => {
    if (!issueKey) return;
    let active = true;
    loadIssue(requestJira, issueKey, () => active)
      .then((data) => {
        if (active) setResult({ issueKey, revision, data });
      })
      .catch((error) => {
        if (active) setResult({ issueKey, revision, error: describeError(error) });
      });
    return () => { active = false; };
  }, [issueKey, revision]);

  if (context && !issueKey) return <Text>Open Issue Compass from a Jira work item.</Text>;
  if (!issueKey || result?.issueKey !== issueKey || result?.revision !== revision)
    return <Inline space="space.100" alignBlock="center"><Spinner size="medium" /><Text>Checking linked work…</Text></Inline>;
  if (result.error)
    return (
      <Stack space="space.100">
        <SectionMessage title="Could not check linked work" appearance="error"><Text>{result.error}</Text></SectionMessage>
        <Button onClick={reload}>Try again</Button>
      </Stack>
    );
  return <Panel data={result.data} reload={reload} />;
}

ForgeReconciler.render(<App />);

