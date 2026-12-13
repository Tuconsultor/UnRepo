/* Nexus Oráculo O1/O2: deterministic local retrieval, no external APIs. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.NexusOracle=api})(typeof globalThis==="undefined"?this:globalThis,function(){
"use strict";
const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const STOP=new Set("a al algo ante bajo con como de del desde durante e el ella en entre es esta este esto ha hasta la las le lo los me mi mis para pero por que quiero necesito se sin sobre su sus un una unos unas y o u the of to and for in with is".split(" "));
const tokens=s=>normalize(s).match(/[a-z0-9]+/g)?.filter(w=>!STOP.has(w))||[];
const stem=w=>w.length>5&&w.endsWith("es")?w.slice(0,-2):w.length>4&&w.endsWith("s")?w.slice(0,-1):w;
const synonyms=[
["ocr","escaneado","escaneados","digitalizacion","reconocimiento textual"],
["archivado web","archivos web","conservar paginas web","preservacion web","captura web"],
["modelo de lenguaje","modelos de lenguaje","llm","inferencia local"],
["ingenieria inversa","desensamblado","analisis binario","sin codigo fuente"],
["seguimiento persistente","continuidad de contexto","memoria de agentes"],
["sintesis rtl","sintesis digital","verilog"],
["orbital","orbitas","dinamica espacial"],
["telemetria","observabilidad","instrumentacion"],
["hardware historico","emulacion","arquitecturas historicas"],
["tareas asincronas","colas de tareas","procesamiento distribuido"],
["firmware","memoria flash","chips flash"],
["modelado parametrico","modelado tridimensional","cad"],
["separacion de fuentes","separacion musical","separacion de audio"],
["grafo de conocimiento","grafos de conocimiento","grafos temporales"],
["metadatos","metadata"],["almacenamiento relacional","base relacional","sql"],
["indexacion documental","indexacion de documentos","recuperacion documental"]
];
const lex=s=>tokens(s).map(stem);
const flatten=v=>Array.isArray(v)?v.join(" "):String(v??"");
const safeSource=s=>{try{const u=new URL(s.url);return u.protocol==="https:"&&!u.username&&!u.password&&(s.kind==="primary_documentation"?u.hostname==="github.com"&&/^\/[^/]+\/[^/]+\/blob\/[0-9a-f]{40}\//.test(u.pathname)&&/^[0-9a-f]{40}$/.test(s.blob_sha):["publisher_page","indexed_publication"].includes(s.kind)&&s.blob_sha===null)}catch(_){return false}};
function build(catalog,knowledge,atlas){
 if(catalog.schema_version!==1||knowledge.schema_version!==2||atlas.schema_version!==1||catalog.resource_count!==catalog.resources.length)throw Error("Versiones incompatibles");
 const annotations=new Map(knowledge.annotations.map(a=>[a.resource_id,a]));
 const docs=new Map(),df=new Map(),edges=[];
 for(const r of catalog.resources){
  if(docs.has(r.id))throw Error("ID duplicado");
  const a=annotations.get(r.id),source=a?.sources||[];
  if((a&&(!source.length||a.review_status!=="documentary_review"))||source.some(s=>!safeSource(s)))throw Error("Fuente documental inválida");
  const fields={title:r.title,description:r.description,category:r.category,tags:flatten(r.tags),capabilities:flatten([...new Set([...r.capabilities,...(a?.capabilities||[])])].filter(v=>v!==r.description)),use_cases:flatten([...new Set([...r.use_cases,...(a?.use_cases||[])])]),identifier:r.id.split("/").pop()};
  const terms=new Map(),fieldTerms={};
  const weights={title:4,identifier:5,description:1.25,category:.5,tags:1,capabilities:3,use_cases:1};
  for(const [f,text] of Object.entries(fields)){fieldTerms[f]=new Set(lex(text));for(const t of fieldTerms[f])terms.set(t,(terms.get(t)||0)+weights[f])}
  for(const t of terms.keys())df.set(t,(df.get(t)||0)+1);
  docs.set(r.id,{r,a,fields,terms,fieldTerms,source});
 }
 if(annotations.size!==knowledge.annotations.length||[...annotations.keys()].some(id=>!docs.has(id)))throw Error("Anotación inválida");
 for(const a of annotations.values())for(const rel of a.relations){if(!docs.has(rel.target_id)||!a.sources.some(s=>s.url===rel.evidence_url))throw Error("Relación documental inválida");edges.push({source_id:a.resource_id,target_id:rel.target_id,kind:rel.kind,status:"source_documented",reason:rel.reason,evidence:[{resource_id:a.resource_id,url:rel.evidence_url,blob_sha:a.sources.find(s=>s.url===rel.evidence_url).blob_sha}]})}
 for(const e of atlas.editorial_edges){
  if(!docs.has(e.source_id)||!docs.has(e.target_id)||e.status!=="hypothesis_not_tested"||e.evidence.length!==2||new Set(e.evidence.map(p=>p.resource_id)).size!==2||!e.evidence.every(p=>[e.source_id,e.target_id].includes(p.resource_id)&&docs.get(p.resource_id).source.some(s=>s.url===p.url&&s.blob_sha===p.blob_sha)))throw Error("Hipótesis inválida");
  edges.push(e);
 }
 const N=docs.size,idf=t=>Math.log(1+(N-(df.get(t)||0)+.5)/((df.get(t)||0)+.5));
 const categories=[...new Set(catalog.resources.map(r=>r.category))].sort();
 const taxonomy=knowledge.taxonomy.map(t=>({code:t.code,label:t.label}));
 function search(query,opts={}){
  query=String(query??"").trim().slice(0,500);
  const q=normalize(query),base=[...new Set(lex(query))],expanded=new Set();
  for(const group of synonyms)if(group.some(s=>q.includes(s)&&s.length>=3))for(const t of group.flatMap(lex))if(!base.includes(t))expanded.add(t);
  const unknown=base.filter(t=>!df.has(t)),known=base.filter(t=>df.has(t));
  const results=[],allow=d=>(!opts.category||d.r.category===opts.category)&&(!opts.review|| (d.a?"documentary_review":"pending_review")===opts.review)&&(!opts.frontier||d.a?.frontier.some(f=>f.code===opts.frontier));
  for(const d of docs.values()){
   if(!allow(d)||!base.length)continue;
   const matched=known.filter(t=>d.terms.has(t));if(!matched.length)continue;
   let score=matched.reduce((s,t)=>s+idf(t)*Math.min(d.terms.get(t),9),0);
   for(const t of expanded)if(d.terms.has(t))score+=0.35*idf(t)*Math.min(d.terms.get(t),6);
   const title=normalize(d.r.title),identifier=normalize(d.fields.identifier);
   if(q===identifier||q===title)score+=80;else if(title.includes(q))score+=24;
   score*=.65+.35*matched.length/Math.max(1,base.length);
   results.push({d,score,matched,via:null});
  }
  results.sort((a,b)=>b.score-a.score||a.d.r.id.localeCompare(b.d.r.id));
  // One-hop expansion is explicit; never use membership as evidence.
  if(opts.expand&&results.length){
   const direct=new Map(results.map(x=>[x.d.r.id,x]));
   for(const seed of results.slice(0,3))for(const e of edges){
    if(opts.relation&&e.status!==opts.relation)continue;
    const id=e.source_id===seed.d.r.id?e.target_id:e.target_id===seed.d.r.id?e.source_id:null;
    if(!id||direct.has(id)||!allow(docs.get(id)))continue;
    const x={d:docs.get(id),score:seed.score*(e.status==="source_documented"?.28:.16),matched:[],via:{seed_id:seed.d.r.id,status:e.status,reason:e.reason}};
    direct.set(id,x);results.push(x);
   }
   results.sort((a,b)=>b.score-a.score||a.d.r.id.localeCompare(b.d.r.id));
  }
  const limit=Math.max(1,Math.min(50,Number(opts.limit)||10));
  const selected=results.slice(0,limit);
  const candidates=selected.map((x,i)=>({resource_id:x.d.r.id,source_url:x.d.r.source_url,notice:x.d.r.usage_notice,level:x.d.r.technical_level,title:x.d.r.title,category:x.d.r.category,rank:i+1,score:Math.round(x.score*1000)/1000,matched_fields:Object.keys(x.d.fieldTerms).filter(f=>x.matched.some(t=>x.d.fieldTerms[f].has(t))),review_status:x.d.a?"documentary_review":"pending_review",explanation:x.via?"Expansión Atlas: "+x.via.reason:"Coincidencias: "+x.matched.join(", "),via:x.via,capabilities:x.d.a?.capabilities||[],use_cases:x.d.a?.use_cases||x.d.r.use_cases||[],limitations:x.d.a?.limitations||[x.d.r.usage_notice],evidence_refs:x.d.source.map(s=>({url:s.url,blob_sha:s.blob_sha,kind:s.kind,reviewed_on:s.reviewed_on,scope:s.scope})),description:x.d.r.description}));
  const selectedIds=new Set(candidates.map(c=>c.resource_id));
  const relationships=edges.filter(e=>selectedIds.has(e.source_id)&&selectedIds.has(e.target_id)&&(!opts.relation||e.status===opts.relation));
  // Retrieval is not claim entailment. Generic words do not establish a claim.
  const supported=selected.some(x=>x.d.a&&x.matched.length>=Math.max(1,Math.ceil(base.length*.6)));
  const abstain=!supported;
  return {schema_version:1,query,catalog_revision:catalog.source?.content_sha256||catalog.source?.commit||null,index_revision:"oracle-lexical-v2",retrieval_method:"weighted_lexical_idf_with_curated_synonyms",applied_filters:{category:opts.category||null,review:opts.review||null,frontier:opts.frontier||null,expand:!!opts.expand,relation:opts.relation||null},indexed_count:N,matched_count:results.length,answer_status:abstain?"insufficient_documentary_match":"documentary_candidates_only",candidates,relationships,unknowns:unknown,limitations:["Recuperación léxica; no comprensión semántica ni verificación de afirmaciones.","La evidencia del autor no prueba funcionamiento, compatibilidad o veracidad de la pregunta.","No se genera una respuesta factual automática."],warnings:abstain?["No hay coincidencia documental suficiente para responder con evidencia. Los candidatos son pistas, no confirmaciones."]:["Las fuentes son documentación registrada; comprobar alcance y vigencia."]};
 }
 return {search,categories,taxonomy,indexed_count:N};
}
return {build,normalize,tokens};
});
