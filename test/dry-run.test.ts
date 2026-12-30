import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DryRunPublisher,DryRunRepository,ConsoleNotifier} from "../src/dry-run.ts";
import {PublicationPipeline} from "../src/publication-pipeline.ts";
import {CoverService} from "../src/cover-service.ts";
import {nextPublication} from "../src/scheduler.ts";
const post={id:9,category:"AI",title:"Test",imagePrompt:"prompt",message:"body"};
test("dry-run pipeline writes both covers and never saves source status",async()=>{
 const root=await mkdtemp(join(tmpdir(),"smm-dry-"));
 try{
 const notifier=new ConsoleNotifier();let writes=0;
 const repository=new DryRunRepository({pending:async()=>[post],markScheduled:async()=>{writes++;}});
 const covers=new CoverService("compare",{generate:async()=>Buffer.from("ai")},{render:async(_,b)=>b},{get:async()=>Buffer.from("static")});
 const publisher=new DryRunPublisher(root,[100],"compare",notifier.warnings);
 assert.equal(await new PublicationPipeline("test",{repository,covers,publisher,notifier,scheduler:{next:()=>200}},()=>100).run(),1);
 assert.equal(writes,0);assert.equal(await readFile(join(root,"009","cover-ai.jpg"),"utf8"),"ai");
 assert.equal(await readFile(join(root,"009","cover-static.jpg"),"utf8"),"static");
 assert.equal(await readFile(join(root,"009","message.txt"),"utf8"),"body");
 const meta=JSON.parse(await readFile(join(root,"009","publication.json"),"utf8"));assert.equal(meta.publishDate,200);assert.equal(meta.fallback,false);
 await publisher.schedule({postId:9,message:"other",covers:[Buffer.from("a"),Buffer.from("b")],publishDate:300});
 assert.equal(await readFile(join(root,"009","message.txt"),"utf8"),"other");
 assert.equal(await readFile(join(root,"009","cover-ai.jpg"),"utf8"),"a");
 const staticPublisher=new DryRunPublisher(root,[],"static",new Map());
 await staticPublisher.schedule({postId:9,message:"static",covers:[Buffer.from("new")],publishDate:400});
 assert.deepEqual((await readdir(join(root,"009"))).sort(),["cover-static.jpg","message.txt","publication.json"]);
 await assert.rejects(staticPublisher.schedule({postId:9,message:"bad",covers:[Buffer.from("bad")],publishDate:NaN}),/Invalid time value/);
 assert.equal(await readFile(join(root,"009","message.txt"),"utf8"),"static");
 assert.deepEqual(await readdir(root),["009"]);
 }finally{await rm(root,{recursive:true,force:true});}
});
test("fallback output is correctly named",async()=>{
 const root=await mkdtemp(join(tmpdir(),"smm-dry-"));
 try{
 const notifier=new ConsoleNotifier();notifier.warnings.set(9,{project:"test",post:{id:9,title:"Test"},stage:"generate-image",reason:"quota"});
 const publisher=new DryRunPublisher(root,[],"compare",notifier.warnings);
 await publisher.schedule({postId:9,message:"body",covers:[Buffer.from("static")],publishDate:200});
 assert.deepEqual((await readdir(join(root,"009"))).sort(),["cover-static.jpg","message.txt","publication.json"]);
 assert.equal(JSON.parse(await readFile(join(root,"009","publication.json"),"utf8")).fallback,true);
 }finally{await rm(root,{recursive:true,force:true});}
});
test("dry-run selection uses only repository queue",async()=>{
 const source={pending:async()=>[post,{...post,id:10}],markScheduled:async()=>{throw Error("unexpected write");}};
 assert.deepEqual((await new DryRunRepository(source,undefined,1).pending()).map(p=>p.id),[9]);
 assert.deepEqual((await new DryRunRepository(source,10).pending()).map(p=>p.id),[10]);
 await assert.rejects(new DryRunRepository(source,11).pending(),/not found/);
});
test("custom schedule changes interval and window",()=>{
 const now=Date.parse("2026-12-28T08:00:00Z")/1000;
 assert.equal(nextPublication([now],now,()=>0,{intervalDays:1,weekdays:[600,600],weekends:[600,600]}),Date.parse("2026-12-29T07:00:00Z")/1000);
});

test("local publication failures do not require external reconciliation",async()=>{
 const root=await mkdtemp(join(tmpdir(),"smm-dry-"));
 try{
 const publisher=new DryRunPublisher(root,[],"compare",new Map());
 const notifier=new ConsoleNotifier();
 const repository=new DryRunRepository({pending:async()=>[post],markScheduled:async()=>{}});
 await assert.rejects(new PublicationPipeline("test",{repository,publisher,notifier,covers:{prepare:async()=>[Buffer.from("one")]},scheduler:{next:()=>200}},()=>100).run(),(e:any)=>e.notice.stage==="publish"&&e.notice.retrySafety==="before-publication");
 }finally{await rm(root,{recursive:true,force:true});}
});
