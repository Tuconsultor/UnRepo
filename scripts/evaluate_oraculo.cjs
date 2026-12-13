#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict"),{performance}=require("node:perf_hooks");
const {build}=require("../assets/js/oraculo-engine.js");
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const c=read("data/catalog.json"),k=read("data/knowledge-v2.json"),a=read("data/atlas.json"),e=read("data/oraculo-eval-v1.json");
const engine=build(c,k,a),ids=new Set(c.resources.map(r=>r.id)),ann=new Map(k.annotations.map(r=>[r.resource_id,r]));
assert.equal(engine.indexed_count,c.resource_count);assert.equal(e.cases.length,50);assert.equal(new Set(e.cases.map(t=>t.id)).size,50);
for(const r of c.resources){
 const top=engine.search(r.title,{limit:1}).candidates[0];
 assert.equal(top?.resource_id,r.id,"Exact title lost: "+r.title);
 assert.equal(top?.source_url,r.source_url);
 assert.equal(top.use_cases[0],r.use_cases[0]);
}
for(const kind of ["primary_documentation","publisher_page","indexed_publication"]){
 const invalid=structuredClone(k),ref=invalid.annotations.find(x=>x.sources[0]?.kind===kind).sources[0];
 ref.blob_sha=ref.blob_sha===null?"0".repeat(40):null;
 assert.throws(()=>build(c,invalid,a));
}
console.log("PASS: exact title, example and destination for "+c.resource_count+" entries; invalid evidence rejected");
const groups={},latency=[],results=[];
for(const t of e.cases){
 assert.ok(t.relevant_ids.every(id=>ids.has(id)));assert.equal(t.expect_abstain,t.relevant_ids.length===0);
 const start=performance.now(),r=engine.search(t.query,{limit:5,expand:true});latency.push(performance.now()-start);
 assert.deepEqual(r,engine.search(t.query,{limit:5,expand:true}),"non-deterministic ranking");
 assert.equal(r.indexed_count,c.resource_count);
 const got=r.candidates.map(x=>x.resource_id),hits=t.relevant_ids.filter(id=>got.includes(id)).length;
 assert.equal(new Set(got).size,got.length);assert.ok(got.every(id=>ids.has(id)));
 for(const x of r.candidates){assert.equal(x.review_status,ann.has(x.resource_id)?"documentary_review":"pending_review");assert.ok(x.evidence_refs.every(p=>ann.get(x.resource_id)?.sources.some(s=>s.url===p.url&&s.blob_sha===p.blob_sha)));if(!ann.has(x.resource_id))assert.equal(x.evidence_refs.length,0)}
 const g=groups[t.group]??={queries:0,hits:0,relevant:0,abstained:0,rr:0};
 g.queries++;g.hits+=hits;g.relevant+=t.relevant_ids.length;g.abstained+=Number(r.answer_status==="insufficient_documentary_match");
 const first=got.findIndex(id=>t.relevant_ids.includes(id));if(first>=0)g.rr+=1/(first+1);
 results.push({id:t.id,query:t.query,expected:t.relevant_ids,found:got,hits,answer_status:r.answer_status});
}
assert.deepEqual(Object.keys(groups).sort(),["capacidad","interdisciplinaria","nombre","problema","sin_evidencia"]);for(const g of Object.values(groups))assert.equal(g.queries,10);
const n=Object.values(groups).reduce((n,g)=>n+g.relevant,0),hits=Object.values(groups).reduce((n,g)=>n+g.hits,0),recall=hits/n,abstention=groups.sin_evidencia.abstained/10,mrr=Object.entries(groups).filter(([name])=>name!=="sin_evidencia").reduce((n,[,g])=>n+g.rr,0)/40;
latency.sort((a,b)=>a-b);const p95=latency[Math.ceil(latency.length*.95)-1];
const report={indexed:engine.indexed_count,queries:e.cases.length,hits,relevant:n,recall_at_5:recall,mrr,abstention_rate:abstention,p95_ms:p95,environment:{node:process.version,platform:process.platform,arch:process.arch},groups,results,limitations:["Editorial seeded set, not independent or blind evaluation","Latency is warm local ranking, not network or browser startup","Abstention is a lexical confidence heuristic, not entailment"]};
fs.mkdirSync("artifacts/oraculo",{recursive:true});fs.writeFileSync("artifacts/oraculo/evaluation.json",JSON.stringify(report,null,2)+"\n");
console.log("ORACULO_EVAL "+JSON.stringify({...report,results:undefined}));
assert.ok(recall>=.9,"Recall@5 below gate");assert.ok(abstention>=.9,"Abstention below gate");assert.ok(p95<=300,"Ranking p95 above gate");
const empty=engine.search("zzzzunrepoimpossibleword");assert.equal(empty.candidates.length,0);assert.equal(empty.answer_status,"insufficient_documentary_match");
assert.ok(engine.search("software",{category:"space",review:"documentary_review",limit:50}).candidates.every(x=>x.category==="space"&&x.review_status==="documentary_review"));
const corrupt=structuredClone(a);corrupt.editorial_edges[0].evidence[0].blob_sha="0".repeat(40);assert.throws(()=>build(c,k,corrupt));
const duplicate=structuredClone(c);duplicate.resources[1].id=duplicate.resources[0].id;assert.throws(()=>build(duplicate,k,a));
const bad=structuredClone(k);bad.annotations[0].sources[0].url="javascript:alert(1)";assert.throws(()=>build(c,bad,a));
console.log("PASS Oracle: deterministic retrieval, evidence provenance, filters, malformed data and evaluation gates");
