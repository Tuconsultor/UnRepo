"use strict";
(()=>{
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e};
const link=(url,label)=>{try{const u=new URL(url);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw Error();const a=el("a",label);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";return a}catch(_){return el("span","Enlace no disponible")}};
let engine,last;
const controls=["oracle-query","oracle-category","oracle-review","oracle-frontier","oracle-relation","oracle-expand","oracle-submit","oracle-reset"];
const read=async p=>{const r=await fetch(p);if(!r.ok)throw Error("HTTP "+r.status);return r.json()};
const status=s=>s==="source_documented"?"Relación documentada":"Hipótesis no probada";
function search(){
 const q=$("oracle-query").value.trim();if(!q)return;
 last=engine.search(q,{category:$("oracle-category").value,review:$("oracle-review").value,frontier:$("oracle-frontier").value,expand:$("oracle-expand").checked,relation:$("oracle-relation").value,limit:10});
 const r=last;
 $("oracle-state").textContent=(r.answer_status==="insufficient_documentary_match"?"Evidencia insuficiente para responder. ":"Candidatos documentales; no respuesta demostrada. ")+r.matched_count+" coincidencias · "+r.indexed_count+" recursos indexados.";
 $("oracle-unknown").textContent=r.unknowns.length?"Términos sin coincidencia directa: "+r.unknowns.join(", "):"";
 const cards=r.candidates.map(c=>{
  const card=el("article",undefined,"candidate");
  card.append(el("p",c.rank+". "+(c.evidence_refs[0]?.kind==="indexed_publication"?"Referencia indirecta":c.review_status==="documentary_review"?"Revisión documental":"Revisión pendiente"),"status"),el("h3",c.title),el("p",c.description),el("p",c.explanation,"muted"),el("p","Puntuación léxica: "+c.score+" · no es probabilidad de veracidad.","muted"),el("p","Nivel "+c.level,"muted"),el("p",c.notice,"muted"),link(c.source_url,"Recurso original ↗"));
  const details=el("details");details.append(el("summary","Evidencia, capacidades y límites"));
  if(!c.evidence_refs.length)details.append(el("p","Sin fuentes primarias revisadas registradas. No atribuir capacidades verificadas.","notice"));
  for(const p of c.evidence_refs){details.append(link(p.url,p.blob_sha?"Documento primario ↗":p.kind==="indexed_publication"?"Referencia indirecta ↗":"Página del editor ↗"),el("p",(p.blob_sha?"Blob: "+p.blob_sha+" · ":"")+"Revisión: "+p.reviewed_on),el("p",p.scope,"muted"))}
  for(const [label,arr] of [["Capacidades",c.capabilities],["Aplicaciones",c.use_cases],["Limitaciones",c.limitations]])if(arr.some(v=>v!==c.description && v!==c.notice)){details.append(el("h4",label));const list=el("ul");for(const v of arr)if(v!==c.description && v!==c.notice)list.append(el("li",v));details.append(list)}
  card.append(details);return card
 });
 $("oracle-results").replaceChildren(...cards);if(!cards.length)$("oracle-results").append(el("p","No se encontraron candidatos con estos filtros."));
 const rels=$("oracle-relationships");rels.replaceChildren();
 if(r.relationships.length){rels.append(el("h3","Relaciones Atlas entre candidatos"));for(const e of r.relationships){const card=el("article",undefined,"candidate");card.append(el("strong",status(e.status)),el("p",e.reason),link(e.source_id,"Origen ↗"),el("span"," · "),link(e.target_id,"Destino ↗"));for(const p of e.evidence)card.append(el("p",p.blob_sha,"muted"),link(p.url,"Fuente de relación ↗"));rels.append(card)}}
 $("oracle-export").disabled=false;
}
function reset(){last=null;$("oracle-state").textContent=engine.indexed_count+" recursos listos para búsqueda.";for(const id of ["oracle-results","oracle-relationships","oracle-unknown"])$(id).replaceChildren();$("oracle-export").disabled=true}
async function init(){
 try{
  const [c,k,a]=await Promise.all([read("./data/catalog.json"),read("./data/knowledge-v2.json"),read("./data/atlas.json")]);
  engine=NexusOracle.build(c,k,a);
  for(const v of engine.categories){const o=el("option",v);o.value=v;$("oracle-category").append(o)}
  for(const t of engine.taxonomy){const o=el("option",t.code+" · "+t.label);o.value=t.code;$("oracle-frontier").append(o)}
  for(const id of controls)$(id).disabled=false;
  for(const b of document.querySelectorAll("[data-query]")){b.disabled=false;b.addEventListener("click",()=>{$("oracle-query").value=b.dataset.query;search()})}
  $("oracle-form").addEventListener("submit",e=>{e.preventDefault();search()});
  $("oracle-form").addEventListener("reset",reset);
  $("oracle-export").addEventListener("click",()=>{if(!last)return;const u=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)+"\n"],{type:"application/json"}));const a=el("a");a.href=u;a.download="nexus-oraculo-dossier.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)});
  reset();
 }catch(_){$("oracle-state").textContent="No se pudo cargar o validar Oráculo. El catálogo y Atlas siguen disponibles.";for(const id of controls)$(id).disabled=true}
}
init();
})();
