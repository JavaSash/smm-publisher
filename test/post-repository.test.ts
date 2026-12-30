import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {YamlPostRepository} from "../src/post-repository.ts";
const yaml=(id:number,status="DRAFT")=>`id: ${id}
status: ${status} # keep
category: AI
title: Test
content: "Text #Кик_ИИ"
image_prompt: prompt
`;
async function fixture(t: {after(fn:()=>Promise<void>):void}) {
  const root=await mkdtemp(join(tmpdir(),"smm-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const posted=join(root,"agents/posts/posted"),draft=join(root,"agents/posts/draft");
  await mkdir(posted,{recursive:true});await mkdir(draft,{recursive:true});
  return {posted,draft,repo:new YamlPostRepository(root)};
}
test("repository reads only posted DRAFT and sorts IDs",async t=>{
  const f=await fixture(t);
  await writeFile(join(f.posted,"010_a.yaml"),yaml(10));
  await writeFile(join(f.posted,"002_b.yaml"),yaml(2));
  await writeFile(join(f.posted,"003_c.yaml"),yaml(3,"POSTED"));
  await writeFile(join(f.draft,"001_a.yaml"),yaml(1));
  assert.deepEqual((await f.repo.pending()).map(p=>p.id),[2,10]);
});
test("repository changes only status and rejects repeated save",async t=>{
  const f=await fixture(t);const path=join(f.posted,"001_a.yaml");const source=yaml(1).replaceAll("\n","\r\n");await writeFile(path,source);
  const [p]=await f.repo.pending();await f.repo.markScheduled(p);
  assert.equal(await readFile(path,"utf8"),source.replace("DRAFT","SCHEDULED"));await assert.rejects(f.repo.markScheduled(p));
});
test("repository rejects changed artifact",async t=>{
  const f=await fixture(t);const path=join(f.posted,"001_a.yaml");await writeFile(path,yaml(1));const [p]=await f.repo.pending();await writeFile(path,yaml(1)+"# edit");await assert.rejects(f.repo.markScheduled(p),/changed/);
});
test("repository rejects malformed and duplicate drafts",async t=>{
  const f=await fixture(t);await writeFile(join(f.posted,"001_a.yaml"),yaml(1));await writeFile(join(f.posted,"001_b.yaml"),yaml(1));await assert.rejects(f.repo.pending(),/Duplicate/);
  await writeFile(join(f.posted,"001_b.yaml"),"invalid: [");await assert.rejects(f.repo.pending(),/Invalid YAML/);
});
