import {test} from "node:test";
import assert from "node:assert/strict";
import {CoverService,CoverError} from "../src/cover-service.ts";
import type {CoverMode} from "../src/cover-service.ts";
const post={id:1,category:"AI",title:"Test",imagePrompt:"prompt",message:"body"};
function fixture(mode:CoverMode,fail=false,missing=false){
 const calls:string[]=[];const warnings:string[]=[];
 const service=new CoverService(mode,{generate:async()=>{calls.push("ai");if(fail)throw Error("quota");return Buffer.from("ai")}},
 {render:async(_,image)=>{calls.push("render:"+image);return image}},
 {get:async()=>{calls.push("static");if(missing)throw Error("missing");return Buffer.from("static")}});
 return {calls,warnings,run:()=>service.prepare(post,async reason=>{warnings.push(reason)})};
}
test("auto uses AI only on success",async()=>{const f=fixture("auto");assert.deepEqual((await f.run()).map(String),["ai"]);assert.deepEqual(f.calls,["ai","render:ai"]);});
test("auto falls back and warns",async()=>{const f=fixture("auto",true);assert.deepEqual((await f.run()).map(String),["static"]);assert.deepEqual(f.warnings,["quota"]);});
test("static never calls AI",async()=>{const f=fixture("static");assert.deepEqual((await f.run()).map(String),["static"]);assert.deepEqual(f.calls,["static","render:static"]);});
test("compare returns two covers in order",async()=>{const f=fixture("compare");assert.deepEqual((await f.run()).map(String),["ai","static"]);});
test("compare degrades to static",async()=>{const f=fixture("compare",true);assert.deepEqual((await f.run()).map(String),["static"]);assert.deepEqual(f.warnings,["quota"]);});
test("missing fallback fails with stage",async()=>{const f=fixture("auto",true,true);await assert.rejects(f.run(),(e:unknown)=>e instanceof CoverError && e.stage==="load-background");});
