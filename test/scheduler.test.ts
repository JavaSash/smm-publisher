import {test} from "node:test";
import assert from "node:assert/strict";
import {nextPublication} from "../src/scheduler.ts";
const ts = (s:string) => Date.parse(s)/1000;
const min = ()=>0;
const max = ()=>0.999999;
const now = ts("2026-12-29T09:00:00+03:00");
test("latest timestamp wins regardless of order",()=>{
  assert.equal(nextPublication([ts("2026-12-31T19:00:00+03:00"),now],now,min),ts("2027-01-02T12:00:00+03:00"));
});
test("weekday inclusive endpoints",()=>{
  assert.equal(nextPublication([now],now,min),ts("2026-12-31T18:15:00+03:00"));
  assert.equal(nextPublication([now],now,max),ts("2026-12-31T20:00:00+03:00"));
});
test("Saturday and Sunday inclusive endpoints",()=>{
  for(const [last,next] of [["2026-12-31","2027-01-02"],["2027-01-01","2027-01-03"]]){
    assert.equal(nextPublication([ts(last+"T19:00:00+03:00")],now,min),ts(next+"T12:00:00+03:00"));
    assert.equal(nextPublication([ts(last+"T19:00:00+03:00")],now,max),ts(next+"T18:00:00+03:00"));
  }
});
test("Moscow date rather than UTC date",()=>{
  assert.equal(nextPublication([ts("2026-12-29T22:30:00Z")],now,min),ts("2027-01-01T18:15:00+03:00"));
});
test("empty history starts today",()=>assert.equal(nextPublication([],now,min),ts("2026-12-29T18:15:00+03:00")));
test("stale history starts today",()=>assert.equal(nextPublication([ts("2026-01-01T19:00:00+03:00")],now,min),ts("2026-12-29T18:15:00+03:00")));
test("partly elapsed window uses next future minute",()=>{
  assert.equal(nextPublication([],ts("2026-12-29T18:30:45+03:00"),min),ts("2026-12-29T18:31:00+03:00"));
});
test("last minute remains available before endpoint",()=>assert.equal(nextPublication([],ts("2026-12-29T19:59:59+03:00"),min),ts("2026-12-29T20:00:00+03:00")));
test("elapsed window moves to tomorrow",()=>assert.equal(nextPublication([],ts("2026-12-29T20:00:00+03:00"),min),ts("2026-12-30T18:15:00+03:00")));
test("Friday after window moves to Saturday",()=>assert.equal(nextPublication([],ts("2027-01-01T21:00:00+03:00"),min),ts("2027-01-02T12:00:00+03:00")));
test("leap day calendar arithmetic",()=>assert.equal(nextPublication([ts("2028-02-27T18:00:00+03:00")],now,min),ts("2028-02-29T18:15:00+03:00")));
test("reject invalid timestamps and random values",()=>{
  for(const bad of [NaN,-1,1.5,Infinity,now*1000]) {
    assert.throws(()=>nextPublication([bad],now,min));
    assert.throws(()=>nextPublication([],bad,min));
  }
  for(const bad of [-1,1,NaN,Infinity]) assert.throws(()=>nextPublication([],now,()=>bad));
});
