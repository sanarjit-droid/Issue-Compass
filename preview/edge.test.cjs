const {test}=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const {runInNewContext}=require("node:vm");
const {runtime}=require("./build.cjs");
const ok = value => ({ok:true,json:async()=>value});
const item = (key, links=[], category="new") => ({key,fields:{summary:key,assignee:null,
  issuelinks:links,status:{name:category==="done"?"Done":"To Do",statusCategory:{key:category}}}});
const incoming=(key,label="is blocked by")=>({inwardIssue:{key},type:{inward:label}});
const pending=()=>Promise.withResolvers();
async function harness(request){
  let root, view, key="A-1";
  const modules={react:React,"react-dom/client":{createRoot:()=>({render(){}})}};
  // Reuse the preview components, replacing only Jira context and the network.
  const source=runtime(), index=source.indexOf('modules["./index.jsx"]');
  assert.ok(index>0);
  const ctx={modules,document:{getElementById:()=>({})}};
  runInNewContext(source.slice(0,index),ctx);
  const kit=modules["@forge/react"];
  kit.default.render=el=>{root=el;view=create(el)};
  kit.useProductContext=()=>key?{extension:{issue:{key}}}:{};
  modules["@forge/bridge"].requestJira=request;
  await act(async()=>{runInNewContext(source.slice(index),ctx)});
  return {
    str:()=>JSON.stringify(view.toJSON()),
    go:async k=>{key=k;await act(async()=>{view.update(React.cloneElement(root))})},
    click:async name=>{await act(async()=>{view.root.findAllByType("button")
      .find(b=>b.children.join("")===name).props.onClick()})}
  };
}
for(const mode of ["success","failure"])test("late "+mode+" after navigation never replaces a newer issue",async()=>{
  const wait=pending();
  const ui=await harness(async url=>url.includes("A-1?")?wait.promise:ok(item("B-2")));
  await ui.go("B-2");
  assert.match(ui.str(),/B-2/);
  await act(async()=>{if(mode==="success")wait.resolve(ok(item("A-1")));else wait.reject(Error("private details"))});
  assert.match(ui.str(),/B-2/);
  assert.doesNotMatch(ui.str(),/A-1|private details|Try again/);
});
test("navigation during linked reads discards the old response and pending batch",async()=>{
  const hold=pending();let reads=0;
  const ui=await harness(async url=>{
    if(url.includes("B-2?"))return ok(item("B-2"));
    if(url.includes("issuelinks"))return ok(item("A-1",Array.from({length:7},(_,i)=>incoming("H-"+i))));
    reads++;return hold.promise;
  });
  await ui.go("B-2");
  await act(async()=>{hold.resolve(ok(item("H-1")))});
  assert.equal(reads,4);assert.match(ui.str(),/B-2/);assert.doesNotMatch(ui.str(),/H-1|A-1/);
});
test("network failure hides exception text and Try again recovers",async()=>{
  let calls=0;
  const ui=await harness(async()=>{if(!calls++)throw Error("internal secret");return ok(item("A-1"))});
  assert.doesNotMatch(ui.str(),/internal secret/);assert.match(ui.str(),/Try again/);
  await ui.click("Try again");assert.match(ui.str(),/No linked work/);assert.equal(calls,2);
});
test("restricted, missing and rate-limited linked items expose no embedded metadata",async()=>{
  for (const status of [401,403,404,429]){
    const raw=incoming("HIDDEN-7");raw.inwardIssue.fields={summary:"internal title",assignee:{displayName:"Private Name"}};
    const ui=await harness(async url=>url.includes("issuelinks")?ok(item("A-1",[raw])):{ok:false,status});
    assert.doesNotMatch(ui.str(),/HIDDEN-7|internal title|Private Name|No open blockers/);
    assert.match(ui.str(),/Details unavailable/);
    if(status===429)assert.match(ui.str(),/Wait a moment/);
  }
});
test("neutral, custom and translated relations retain labels without inferred blockers",async()=>{
  const names=["relates to","depends on","est bloqué par","is blocked by design"];
  const ui=await harness(async url=>url.includes("issuelinks")?ok(item("A-1",names.map((v,i)=>incoming("L-"+i,v)))):ok(item("L-7")));
  for(const name of names)assert.ok(ui.str().includes(name));
  assert.doesNotMatch(ui.str(),/open blocker link|Find an owner/);
});
test("missing context clears the prior issue without extra reads",async()=>{
  let calls=0;
  const ui=await harness(async()=>{calls++;return ok(item("A-1"))});
  await ui.go("");assert.equal(calls,1);assert.doesNotMatch(ui.str(),/A-1/);assert.match(ui.str(),/Open Issue Compass/);
});
test("malformed mixed direction links never start another request",async()=>{
  let calls=0;
  const ui=await harness(async()=>{calls++;return ok(item("A-1",[{...incoming("A-9"),outwardIssue:{key:"A-8"}}]))});
  assert.equal(calls,1);assert.doesNotMatch(ui.str(),/A-8|A-9|No open blockers/);
});
test("two blockers, one done and an unknown category do not hide each other",async()=>{
  const ui=await harness(async url=>{
    if(url.includes("issuelinks"))return ok(item("A-1",[2,3,4,5].map(n=>incoming("B-"+n))));
    const key=url.match(/B-\d/)[0];return ok(item(key,[],({"B-4":"done","B-5":"custom"})[key]||"new"));
  });
  assert.match(ui.str(),/2 open blocker links/);assert.match(ui.str(),/B-2/);assert.match(ui.str(),/B-3/);assert.match(ui.str(),/unavailable|unknown|uncertain/i);
});
test("20 out of 21 links cannot imply a clear release even if all checked items are done",async()=>{
  const ui=await harness(async url=>url.includes("issuelinks")
    ?ok(item("A-1",Array.from({length:21},(_,i)=>incoming("B-"+i))))
    :ok(item(url.match(/B-\d+/)[0],[],"done")));
  assert.match(ui.str(),/Incomplete link information/);assert.match(ui.str(),/first 20 of 21/);
  assert.doesNotMatch(ui.str(),/B-20|No open blockers/);
});
