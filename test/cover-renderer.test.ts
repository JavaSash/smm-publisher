import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {categoryId,CoverRenderer} from "../src/cover-renderer.ts";
const project=JSON.parse(await readFile(new URL("../config/code-and-wallet/brand.json",import.meta.url),"utf8"));
test("all four categories map to exported brand",()=>{
  for(const [key,name] of [["AI","ИИ"],["TECH","Разработка"],["DEV_DIARY","Wimme"],["PERSONAL_FINANCE","Финансы"]] as const){
    assert.equal(categoryId(project,key),project.categories.find((c:any)=>c.name===name).id);
  }
});
test("missing and duplicate categories fail",()=>{
  assert.throws(()=>categoryId({categories:[]},"AI"));
  assert.throws(()=>categoryId({categories:[project.categories[0],project.categories[0]]},"AI"));
});
test("remote renderer rejected",()=>assert.throws(()=>new CoverRenderer("https://example.com")));
test("invalid image rejected before browser launch",async()=>assert.rejects(()=>new CoverRenderer().render({category:"AI",title:"Тест"},Buffer.from("invalid"))));
