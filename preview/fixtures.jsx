import React from "react";
import { createRoot } from "react-dom/client";
const scenarios = [
  ["Release review", "One open blocker, one resolved dependency and one outgoing link."],
  ["No links", "An unassigned work item with no visible links."],
  ["Limited access", "One linked item returns a permission error."],
  ["Long link list", "Only the first 20 of 23 links can be checked."],
  ["Retry a request", "The first read fails. Try again to recover."],
  ["Still blocked", "Both prerequisites are done. Checkout still says Blocked. Try changing the sample status and refreshing."],
];
let scenario = 0;
let done = false;
let reviewed = false;
let failNext = false;
let panel;
const make = (n, summary, completed, name) => ({
  key: "REL-" + n, fields: { summary,
    assignee: name ? { displayName: name } : null,
    status: { name: completed ? "Done" : "In progress",
      statusCategory: { key: completed ? "done" : "indeterminate" } },
  },
});
function links(n, outward = false) {
  return { type: { inward: "is blocked by", outward: "blocks" },
    [outward ? "outwardIssue" : "inwardIssue"]: { key: "REL-" + n } };
}
async function requestJira(url, { method }) {
  if (method !== "GET") throw Error("Preview is read-only");
  const n = Number(url.match(/REL-(\d+)/)[1]);
  const current = scenario;
  if (failNext) { failNext = false; return { ok: false, status: 429 }; }
  if (current === 2 && n === 26) return { ok: false, status: 403 };
  const parent = make(42, "Ship the new checkout flow", false, current === 1 ? null : "Alex Chen");
  if (current === 5 && !reviewed) parent.fields.status.name = "Blocked";
  parent.fields.issuelinks = [
    [links(26), links(32), links(54, true)], [], [links(26), links(32)],
    Array.from({length: 23}, (_,i) => links(100 + i)), [links(26)],
    [links(26), links(32), links(54, true)],
  ][current];
  const data = {
    42: parent, 26: make(26, "Verify payment retries", done, "Mira Rao"),
    32: make(32, "Approve the checkout copy", true, "Jo Lee"),
    54: make(54, "Publish the release notes", false, "Dana Shah"),
  }[n] || make(n, "Regression check " + (n - 99), true, "Sam Park");
  return { ok: true, json: async () => data };
}
const block = (tag, cls) => ({children}) => React.createElement(tag, {className:cls}, children);
const kit = {
  __esModule:true, default: {render(el){panel=el; createRoot(document.getElementById("app")).render(<Demo />);}},
  useProductContext: () => ({extension: { issue: {key:"REL-42"} }}),
  Stack: ({space, children}) => <div className={space==="space.050" ? "row" : "stack"}>{children}</div>,
  Inline: block("div","inline"), Text:block("div","text"),
  Strong:block("b","emphasis"),
  Box:({backgroundColor,children})=><div className={backgroundColor.endsWith("warning")?"item blocker":"item"}>{children}</div>,
  Heading: ({size,children}) => size==="medium" ? <h2>{children}</h2> : <h3>{children}</h3>,
  SectionMessage: ({appearance,title,children}) => <section className={appearance}><strong>{title}</strong>{children}</section>,
  Lozenge: ({appearance,children}) => <span className={"status "+appearance}>{children}</span>,
  Button: ({onClick,children}) => <button onClick={onClick}>{children}</button>,
  Spinner: () => <div role="status">Reading sample items…</div>,
  Link: ({children}) => <strong className="key">{children}</strong>,
};
modules["@forge/react"] = kit;
modules["@forge/bridge"] = {requestJira};
function Demo(){
  const [selected,setSelected] = React.useState(0);
  const [changed,setChanged] = React.useState(false);
  const [revision,setRevision] = React.useState(0);
  function select(i){
    scenario=i; done=i===5; reviewed=false; failNext=i===4;
    setChanged(false); setSelected(i); setRevision(v=>v+1);
  }
  return <main>
    <aside><h1>Issue Compass</h1><p>Explore a release decision with sample Jira data.</p>
      <nav aria-label="Sample scenarios">{scenarios.map(([name],i) =>
        <button key={i} aria-pressed={i===selected} onClick={()=>select(i)}>{name}</button>)}</nav>
      <p>{scenarios[selected][1]}</p>
      {selected===5 && <><button className="change" onClick={() => {reviewed=!reviewed;setChanged(reviewed);}}>
        {changed ? "Restore Blocked" : "Set checkout to In progress"}</button>
        <p role="status">Sample checkout is {changed ? "In progress" : "Blocked"}. Select Refresh to check again.</p></>}
      {selected===0 && <><button className="change" onClick={() => {done=!done;setChanged(done);}}>
        {changed ? "Reopen REL-26" : "Mark REL-26 done"}</button>
        <p role="status">{"Sample REL-26 is " + (changed ? "done" : "in progress") + ". Select Refresh in the panel to read changes."}</p></>}
    </aside>
    <article>{React.cloneElement(panel, {key:revision})}</article>
  </main>;
}
