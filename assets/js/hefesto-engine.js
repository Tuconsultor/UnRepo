/* H1: local proposal builder. No execution, installation or claim of compatibility. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.NexusHefesto=api})(typeof globalThis==="undefined"?this:globalThis,function(){
"use strict";
const txt=(v,max=500)=>{if(typeof v!=="string")return "";return v.trim().slice(0,max)};
const items=(v,max=12)=>Array.isArray(v)?v.slice(0,max).map(s=>txt(s)).filter(Boolean):[];
const uri=s=>{try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password}catch(_){return false}};
function build(catalog,knowledge,atlas){
 if(catalog.schema_version!==1||knowledge.schema_version!==2||atlas.schema_version!==1||catalog.resources.length!==catalog.resource_count)throw Error("Datos incompatibles");
 const resources=new Map(catalog.resources.map(r=>[r.id,r])),annotations=new Map(knowledge.annotations.map(a=>[a.resource_id,a]));
 if(resources.size!==catalog.resource_count||annotations.size!==knowledge.annotations.length||[...annotations.keys()].some(id=>!resources.has(id)))throw Error("Identificadores inválidos");
 const refs=id=>(annotations.get(id)?.sources||[]).map(s=>{if(!uri(s.url)||!/^[0-9a-f]{40}$/.test(s.blob_sha))throw Error("Procedencia inválida");return {resource_id:id,url:s.url,blob_sha:s.blob_sha,reviewed_on:s.reviewed_on,scope:s.scope}});
 const relations=[];
 for(const a of annotations.values())for(const r of a.relations){
  const evidence=refs(a.resource_id).filter(x=>x.url===r.evidence_url);
  if(!resources.has(r.target_id)||!evidence.length)throw Error("Relación inválida");
  relations.push({source_id:a.resource_id,target_id:r.target_id,kind:r.kind,status:"source_documented",reason:r.reason,evidence_refs:evidence});
 }
 for(const e of atlas.editorial_edges){
  if(!resources.has(e.source_id)||!resources.has(e.target_id)||e.status!=="hypothesis_not_tested"||e.evidence.length!==2||new Set(e.evidence.map(p=>p.resource_id)).size!==2||!e.evidence.every(p=>[e.source_id,e.target_id].includes(p.resource_id)&&refs(p.resource_id).some(s=>s.url===p.url&&s.blob_sha===p.blob_sha)))throw Error("Hipótesis inválida");
  relations.push({source_id:e.source_id,target_id:e.target_id,kind:e.kind,status:e.status,reason:e.reason,evidence_refs:e.evidence.map(p=>refs(p.resource_id).find(s=>s.url===p.url&&s.blob_sha===p.blob_sha))});
 }
 function importDossier(d){
  if(!d||d.schema_version!==1||!Array.isArray(d.candidates)||d.candidates.length>50||d.index_revision!=="oracle-lexical-v1")throw Error("Dossier Oráculo v1 inválido");
  const ids=d.candidates.map(c=>c.resource_id);
  if(new Set(ids).size!==ids.length||ids.some(id=>!resources.has(id)))throw Error("Dossier contiene recursos desconocidos o duplicados");
  // Never trust imported assertions, evidence, roles or compatibility.
  return {query:txt(d.query),candidate_ids:ids,revision_matches:d.catalog_revision===(catalog.source?.commit||null),source_status:"untrusted_import_rehydrated_from_catalog"};
 }
 function design(input){
  const objective=txt(input.objective,1000);
  if(!objective)throw Error("Define un objetivo");
  if(!Array.isArray(input.components)||input.components.length<1||input.components.length>12)throw Error("Selecciona entre 1 y 12 componentes");
  const ids=input.components.map(c=>c.resource_id);
  if(new Set(ids).size!==ids.length||ids.some(id=>!resources.has(id)))throw Error("Componentes desconocidos o duplicados");
  const components=input.components.map(c=>{
   const r=resources.get(c.resource_id),a=annotations.get(r.id);
   return {resource_id:r.id,title:r.title,role:txt(c.role)||"Rol por definir",version:null,inputs:items(c.inputs),outputs:items(c.outputs),contracts_status:"user_proposed_not_verified",license:r.license||null,license_status:r.license?"catalog_declared_not_verified":"unknown",prerequisites:items(r.prerequisites),review_status:a?"documentary_review":"pending_review",limitations:a?.limitations||[],evidence_refs:refs(r.id)};
  });
  const selected=new Set(ids),interfaces=[],seen=new Set();
  const raw=input.interfaces||[];
  if(!Array.isArray(raw)||raw.length>24)throw Error("Demasiadas interfaces");
  for(const i of raw){
   const from=i.from_component,to=i.to_component,key=from+"|"+to;
   if(!selected.has(from)||!selected.has(to)||from===to||seen.has(key))throw Error("Interfaz inválida o duplicada");
   seen.add(key);
   const related=relations.filter(e=>e.source_id===from&&e.target_id===to||e.source_id===to&&e.target_id===from);
   interfaces.push({from_component:from,to_component:to,expected_format:txt(i.expected_format)||null,format_status:"user_proposed_not_verified",compatibility_status:"unknown",relationship_context:related,evidence_refs:related.flatMap(e=>e.evidence_refs),verification_needed:["Confirmar versiones y formatos en documentación primaria","Validar contrato con datos sintéticos y activos autorizados","Registrar evidencia antes de declarar compatibilidad"]});
  }
  const gaps=components.flatMap(c=>[...(c.version===null?[{resource_id:c.resource_id,issue:"Versión no verificada"}]:[]),...(c.license_status!=="verified"?[{resource_id:c.resource_id,issue:"Licencia pendiente de comprobación"}]:[]),...(!c.evidence_refs.length?[{resource_id:c.resource_id,issue:"Sin revisión documental"}]:[]),...(!c.inputs.length||!c.outputs.length?[{resource_id:c.resource_id,issue:"Contrato de entrada/salida incompleto"}]:[])]);
  for(const i of interfaces)gaps.push({from_component:i.from_component,to_component:i.to_component,issue:"Compatibilidad no demostrada"});
  const alternatives=(input.alternative_ids||[]);if(!Array.isArray(alternatives)||alternatives.length>12||new Set(alternatives).size!==alternatives.length||alternatives.some(id=>!resources.has(id)||selected.has(id)))throw Error("Alternativas inválidas");
  const evidence=[...new Map(components.flatMap(c=>c.evidence_refs).map(e=>[e.resource_id+"|"+e.url,e])).values()];
  return {schema_version:1,design_type:"hefesto-design/v1",design_id:"hefesto-"+Date.now(),created_at:new Date().toISOString(),catalog_revision:catalog.source?.commit||null,objective,constraints:items(input.constraints),assumptions:items(input.assumptions),environment:txt(input.environment)||null,budget:txt(input.budget)||null,acceptance_criteria:items(input.acceptance_criteria),components,interfaces,alternatives:alternatives.map(id=>({resource_id:id,title:resources.get(id).title,reason:"Candidato alternativo; comparación pendiente",evidence_refs:refs(id)})),gaps,risks:["Dependencias, compatibilidad y licencias no verificadas","Datos externos no confiables; riesgo de privacidad y errores de interpretación"],safeguards:["Revisión humana antes de ejecutar o instalar","Usar activos propios o autorizados y datos sintéticos","No enviar datos privados ni ejecutar código automáticamente","No promover hipótesis sin pruebas"],experiments:[],overall_status:"proposal",evidence_refs:evidence};
 }
 function markdown(d){
  // Escape user-provided Markdown/HTML to keep the export a readable proposal.
  const esc=s=>String(s??"No evaluado").replace(/[\\\`*_{}\[\]()#+.!|<>~]/g,"\\$&").replace(/[\r\n]+/g," ");
  const lines=["# Hefesto H1 — propuesta", "", "Estado: PROPUESTA, no integración probada.","","## Objetivo",esc(d.objective),"","## Restricciones",...d.constraints.map(x=>"- "+esc(x)),"","## Supuestos",...d.assumptions.map(x=>"- "+esc(x)),"","Entorno: "+esc(d.environment),"Presupuesto: "+esc(d.budget),"","## Componentes"];
  for(const c of d.components)lines.push("- "+esc(c.title)+" — "+esc(c.role),"  - Versión: no verificada; licencia: "+esc(c.license)+" ("+esc(c.license_status)+")","  - Entradas propuestas: "+esc(c.inputs.join(", ")||null),"  - Salidas propuestas: "+esc(c.outputs.join(", ")||null),...c.evidence_refs.map(p=>"  - Fuente primaria: "+esc(p.url)+" · SHA "+esc(p.blob_sha)));
  lines.push("","## Interfaces",...d.interfaces.map(i=>"- "+esc(i.from_component)+" → "+esc(i.to_component)+" · formato propuesto: "+esc(i.expected_format)+" · compatibilidad desconocida"),"","## Alternativas",...d.alternatives.map(a=>"- "+esc(a.title)+" · "+esc(a.reason)),"","## Brechas",...d.gaps.map(g=>"- "+esc(g.resource_id||g.from_component+" → "+g.to_component)+": "+esc(g.issue)),"","## Criterios de aceptación",...d.acceptance_criteria.map(x=>"- "+esc(x)),"","## Salvaguardas",...d.safeguards.map(x=>"- "+esc(x)),"","No se ejecutaron pruebas ni herramientas externas. H2 permanece pendiente.");
  return lines.join("\n")+"\n";
 }
 return {importDossier,design,markdown,resources:[...resources.values()].map(r=>({id:r.id,title:r.title,category:r.category})),indexed_count:resources.size};
}
return {build};
});
