import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Readable,Writable} from "node:stream";
import {structure,run} from "./structure.mjs";
const input={url:"https://example.com/",title:"Example",markdown:"Intro 🌲\r\n\r\n# Shipping\r\n\r\nShips weekdays.\n\n## Returns\nCash or credit."};
test("returns exact slices, heading levels, and independently computed digest",()=>{
 const out=structure(input);
 assert.deepEqual(out.sections.map(x=>x.heading),[null,"Shipping","Returns"]);
 assert.deepEqual(out.sections.map(x=>x.level),[null,1,2]);
 for(const s of out.sections) assert.equal(input.markdown.slice(s.start,s.end),s.text);
 assert.equal(out.sha256,createHash("sha256").update(input.markdown).digest("hex"));
 assert.equal(out.source_verified,false);
});
test("rejects private URL syntax, missing data, and unbounded output",()=>{
 for(const url of ["http://example.com","https://user@example.com","https://example.com/?token=x","https://example.com/#a","https://example.com:8443/"]) assert.throws(()=>structure({...input,url}));
 assert.throws(()=>structure({...input,markdown:undefined}));
 assert.throws(()=>structure({...input,markdown:"x".repeat(1024*1024+1)}));
 assert.throws(()=>structure({...input,markdown:"# x\ny\n".repeat(257)}));
});
test("stdin-to-JSON entry never makes a request",async()=>{
 let data="";
 await run(Readable.from([JSON.stringify(input)]),new Writable({write(c,e,cb){data+=String(c);cb();}}));
 assert.deepEqual(JSON.parse(data),structure(input));
 await assert.rejects(run(Readable.from(["not JSON"]),new Writable({write(c,e,cb){cb();}})));
});
