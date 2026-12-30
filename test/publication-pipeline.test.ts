import {test} from "node:test";
import assert from "node:assert/strict";
import {PublicationPipeline,PipelineError} from "../src/publication-pipeline.ts";
import type {PipelineDependencies,FailureNotice,PublicationPost} from "../src/pipeline-contracts.ts";
const post = (id:number):PublicationPost=>({id,title:"Post "+id,category:"AI",imagePrompt:"prompt",message:"body"});
function fixture(queue=[post(2),post(1)]) {
  const calls:string[]=[];
  const notices:FailureNotice[]=[];
  const dates:number[][]=[];
  const deps:PipelineDependencies={
    repository:{pending:async()=>{calls.push("scan");return queue},markScheduled:async p=>{calls.push("save:"+p.id)}},
    generator:{generate:async()=>{calls.push("generate");return Buffer.from("image")}},
    renderer:{render:async p=>{calls.push("render:"+p.id);return Buffer.from("cover")}},
    scheduler:{next:history=>{dates.push([...history]);return Math.max(...history,100)+10}},
    publisher:{getPublicationDates:async()=>{calls.push("history");return [100]},schedule:async p=>{calls.push("publish:"+p.postId);assert.equal(p.message,"body");assert.equal(p.cover.toString(),"cover");return {externalId:"vk-"+p.postId}}},
    notifier:{failure:async n=>{notices.push(n)}}
  };
  return {deps,calls,notices,dates,run:()=>new PublicationPipeline("test",deps,()=>100).run()};
}
test("empty queue does not invoke external dependencies",async()=>{
  const f=fixture([]);assert.equal(await f.run(),0);assert.deepEqual(f.calls,["scan"]);
});
test("sorts queue and schedules sequentially with updated history",async()=>{
  const f=fixture();assert.equal(await f.run(),2);
  assert.deepEqual(f.calls,["scan","history","generate","render:1","publish:1","save:1","generate","render:2","publish:2","save:2"]);
  assert.deepEqual(f.dates,[[100],[100,110]]);
});
test("duplicate IDs fail before external calls",async()=>{
  const f=fixture([post(1),post(1)]);await assert.rejects(f.run(),PipelineError);
  assert.deepEqual(f.calls,["scan"]);assert.equal(f.notices[0].stage,"scan");
});
test("scan error reports reason without contacting publisher",async()=>{
  const f=fixture();f.deps.repository.pending=async()=>{throw Error("bad.yaml: Invalid YAML")};
  await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].reason,"bad.yaml: Invalid YAML");assert.equal(f.notices[0].remaining,undefined);
});
test("generation failure stops batch and notifies",async()=>{
  const f=fixture();f.deps.generator.generate=async()=>{throw Error("quota")};
  await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].stage,"generate-image");assert.equal(f.notices[0].post?.id,1);assert.equal(f.notices[0].remaining,2);assert.equal(f.notices[0].retrySafety,"before-publication");assert.deepEqual(f.calls,["scan","history"]);
});
test("publication failure does not save status and requires reconciliation",async()=>{
  const f=fixture();f.deps.publisher.schedule=async()=>{throw Error("timeout")};
  await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].retrySafety,"reconcile-required");assert.equal(f.notices[0].stage,"publish");assert.ok(!f.calls.some(c=>c.startsWith("save")));
});
test("status failure retains remote confirmation and stops batch",async()=>{
  const f=fixture();f.deps.repository.markScheduled=async()=>{throw Error("disk")};
  await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].externalId,"vk-1");assert.equal(f.notices[0].publishDate,110);assert.equal(f.notices[0].stage,"save-status");assert.equal(f.notices[0].retrySafety,"reconcile-required");
});
test("notification failure preserves original cause",async()=>{
  const f=fixture();const original=Error("original");f.deps.generator.generate=async()=>{throw original};f.deps.notifier.failure=async()=>{throw Error("notification")};
  await assert.rejects(f.run(),(e:unknown)=>e instanceof PipelineError && e.cause===original && e.notificationFailed);
});
test("invalid or elapsed date never publishes",async()=>{
  const f=fixture();f.deps.scheduler.next=()=>100;await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].stage,"schedule-date");
  const g=fixture();let calls=0;await assert.rejects(new PublicationPipeline("test",g.deps,()=>++calls===1?100:110).run(),PipelineError);assert.ok(!g.calls.some(c=>c.startsWith("publish")));
});
test("partial success is reflected in failure notice",async()=>{
  const f=fixture();f.deps.renderer.render=async p=>{if(p.id===2)throw Error("render");return Buffer.from("cover")};
  await assert.rejects(f.run(),PipelineError);assert.equal(f.notices[0].completed,1);assert.equal(f.notices[0].remaining,1);
});
test("missing remote confirmation does not save status",async()=>{
  const f=fixture();f.deps.publisher.schedule=async()=>({externalId:""});await assert.rejects(f.run(),PipelineError);assert.ok(!f.calls.some(c=>c.startsWith("save")));
});
