#!/usr/bin/env node
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const {build}=require("../assets/js/hefesto-engine.js");
const {build:buildOracle}=require("../assets/js/oraculo-engine.js");
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const c=read("data/catalog.json"),k=read("data/knowledge-v2.json"),a=read("data/atlas.json"),p=read("data/hefesto-examples.json");
const engine=build(c,k,a),oracle=buildOracle(c,k,a),ids=new Set(c.resources.map(r=>r.id)),anns=new Map(k.annotations.map(x=>[x.resource_id,x]));
assert.equal(engine.indexed_count,c.resource_count);assert.equal(p.examples.length,3);
const report=[];
for(const e of p.examples){
 const d=engine.design(e);assert.equal(d.overall_status,"proposal");assert.equal(d.components.length,3);assert.equal(d.interfaces.length,2);assert.equal(d.experiments.length,0);
 for(const x of d.components){assert.ok(ids.has(x.resource_id));assert.equal(x.version,null);assert.notEqual(x.license_status,"verified");assert.ok(x.evidence_refs.every(s=>anns.get(x.resource_id)?.sources.some(r=>r.url===s.url&&r.blob_sha===s.blob_sha)))}
 for(const i of d.interfaces){assert.equal(i.compatibility_status,"unknown");assert.ok(i.verification_needed.length>0)}
 assert.ok(engine.markdown(d).includes("PROPUESTA"));assert.ok(d.gaps.length>0);report.push({id:e.id,components:d.components.length,interfaces:d.interfaces.length,gaps:d.gaps.length,source_count:d.evidence_refs.length});
}
const raw=oracle.search("warcio",{limit:5,expand:true});const imported=engine.importDossier(raw);assert.ok(imported.candidate_ids.includes("https://github.com/webrecorder/warcio"));
const forged=structuredClone(raw);forged.candidates[0].evidence_refs=[{url:"https://fake.invalid",blob_sha:"0".repeat(40)}];forged.candidates[0].role="untrusted";
assert.deepEqual(engine.importDossier(forged),imported);
const bad=structuredClone(raw);bad.candidates[0].resource_id="https://fake.invalid";assert.throws(()=>engine.importDossier(bad));
const duplicate=structuredClone(p.examples[0]);duplicate.components.push(duplicate.components[0]);assert.throws(()=>engine.design(duplicate));
const orphan=structuredClone(p.examples[0]);orphan.interfaces[0].to_component="https://fake.invalid";assert.throws(()=>engine.design(orphan));
const self=structuredClone(p.examples[0]);self.interfaces[0].to_component=self.interfaces[0].from_component;assert.throws(()=>engine.design(self));
const incompatible=structuredClone(p.examples[0]);incompatible.interfaces[0].compatibility_status="tested";incompatible.components[0].license_status="verified";assert.equal(engine.design(incompatible).interfaces[0].compatibility_status,"unknown");
const corrupt=structuredClone(a);corrupt.editorial_edges[0].evidence[0].blob_sha="0".repeat(40);assert.throws(()=>build(c,k,corrupt));
const unsafe=structuredClone(k);unsafe.annotations[0].sources[0].url="javascript:alert(1)";assert.throws(()=>build(c,unsafe,a).design({objective:"test",components:[{resource_id:unsafe.annotations[0].resource_id}]}));
const malicious=structuredClone(p.examples[0]);malicious.objective="<script>alert(1)</script>";assert.ok(!engine.markdown(engine.design(malicious)).includes("<script>"));
fs.mkdirSync("artifacts/hefesto",{recursive:true});fs.writeFileSync("artifacts/hefesto/evaluation.json",JSON.stringify({indexed:engine.indexed_count,examples:report,interfaces_unknown:report.reduce((n,x)=>n+x.interfaces,0),note:"Design validation only; no external software executed."},null,2));
console.log("PASS Hefesto H1: three proposals, six unknown interfaces, Oracle dossier import, canonical provenance, invalid references and safe Markdown");
