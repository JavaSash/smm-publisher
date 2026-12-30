import {test} from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {loadProject,projectPath} from "../src/project-config.ts";
test("loads real project configuration and validates backgrounds",async()=>{
 const config=await loadProject(fileURLToPath(new URL("../config/",import.meta.url)),"code-and-wallet","static");
 assert.equal(config.mode,"static");assert.equal(config.schedule.intervalDays,2);assert.equal(config.categories.AI,"ИИ");
 const bytes=await config.provider.get("AI");assert.equal(bytes[0],255);
});
test("rejects escaping paths and project IDs",async()=>{
 assert.throws(()=>projectPath("config","../secret"),/outside/);
 await assert.rejects(loadProject("config","../secret"),/Invalid project ID/);
});
