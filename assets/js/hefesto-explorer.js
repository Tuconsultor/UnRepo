"use strict";
(()=>{
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e};
const lines=v=>v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
const read=async p=>{const r=await fetch(p);if(!r.ok)throw Error("HTTP "+r.status);return r.json()};
let engine,examples,resources,components=[],interfaces=[],alternatives=[],imported=null,last=null;
const status=s=>{$("hf-state").textContent=s};
const controls=["objective","constraints","assumptions","environment","budget","criteria"];
function invalidate(){last=null;$("hf-result").replaceChildren();$("hf-json").disabled=true;$("hf-md").disabled=true}
function option(id,title){const e=el("option",title);e.value=id;return e}
function refreshResources(){const q=$("hf-search").value.toLowerCase();$("hf-resource").replaceChildren(...engine.resources.filter(r=>(r.title+" "+r.category).toLowerCase().includes(q)).map(r=>option(r.id,r.title)))}
function button(label,fn){const b=el("button",label,"btn");b.type="button";b.addEventListener("click",fn);return b}
function field(label,value,fn,multi=false){const l=el("label",label),v=el(multi?"textarea":"input");v.value=value;v.maxLength=500;v.addEventListener("input",()=>{fn(v.value);invalidate()});l.append(v);return l}
function render(){
 const target=$("hf-components");target.replaceChildren();
 for(const c of components){const card=el("article",undefined,"record");card.append(el("h3",resources.get(c.resource_id).title),field("Rol propuesto",c.role,v=>c.role=v),field("Entradas propuestas (una por línea)",c.inputs.join("\n"),v=>c.inputs=lines(v),true),field("Salidas propuestas (una por línea)",c.outputs.join("\n"),v=>c.outputs=lines(v),true),button("Quitar componente",()=>{components=components.filter(x=>x!==c);interfaces=interfaces.filter(i=>i.from_component!==c.resource_id&&i.to_component!==c.resource_id);invalidate();render()}));target.append(card)}
 const options=()=>components.map(c=>option(c.resource_id,resources.get(c.resource_id).title));
 $("hf-from").replaceChildren(...options());$("hf-to").replaceChildren(...options());
 if(components.length>1)$("hf-to").selectedIndex=1;
 $("hf-interfaces").replaceChildren(...interfaces.map(i=>{const card=el("article",undefined,"record");card.append(el("p",resources.get(i.from_component).title+" → "+resources.get(i.to_component).title),el("p","Formato propuesto: "+(i.expected_format||"desconocido")+" · compatibilidad desconocida","muted"),button("Quitar interfaz",()=>{interfaces=interfaces.filter(x=>x!==i);invalidate();render()}));return card}));
 $("hf-alternatives").textContent=alternatives.length?"Alternativas: "+alternatives.map(id=>resources.get(id).title).join(" · "):"Sin alternativas seleccionadas.";
}
function add(id){if(!resources.has(id)||components.some(c=>c.resource_id===id)||components.length>=12)return false;alternatives=alternatives.filter(x=>x!==id);components.push({resource_id:id,role:"",inputs:[],outputs:[]});return true}
function loadExample(){const e=examples.find(e=>e.id===$("hf-example").value);if(!e)return;components=JSON.parse(JSON.stringify(e.components));interfaces=JSON.parse(JSON.stringify(e.interfaces));alternatives=[...e.alternative_ids];$("hf-objective").value=e.objective;$("hf-constraints").value=e.constraints.join("\n");$("hf-assumptions").value=e.assumptions.join("\n");$("hf-environment").value=e.environment;$("hf-budget").value="";$("hf-criteria").value=e.acceptance_criteria.join("\n");invalidate();render();status("Ejemplo cargado: "+e.label+". No es una integración probada.")}
function source(p){const a=el("a","Fuente primaria ↗");a.href=p.url;a.target="_blank";a.rel="noopener noreferrer";return a}
function generate(){try{
 last=engine.design({objective:$("hf-objective").value,constraints:lines($("hf-constraints").value),assumptions:lines($("hf-assumptions").value),environment:$("hf-environment").value,budget:$("hf-budget").value,acceptance_criteria:lines($("hf-criteria").value),components,interfaces,alternative_ids:alternatives});
 const d=last,out=$("hf-result");out.replaceChildren(el("p","PROPUESTA · "+d.components.length+" componentes · "+d.interfaces.length+" interfaces · "+d.gaps.length+" brechas","notice"),el("h3",d.objective));
 for(const c of d.components){const card=el("article",undefined,"record");card.append(el("h3",c.title),el("p",c.role+" · "+c.review_status),el("p","Versión no verificada · licencia "+(c.license||"desconocida")+" · "+c.license_status),el("p","Entradas: "+(c.inputs.join(", ")||"por definir")),el("p","Salidas: "+(c.outputs.join(", ")||"por definir")));for(const p of c.evidence_refs)card.append(source(p),el("p","SHA "+p.blob_sha,"muted"));out.append(card)}
 for(const i of d.interfaces){const card=el("article",undefined,"record");card.append(el("h3",resources.get(i.from_component).title+" → "+resources.get(i.to_component).title),el("p","Compatibilidad desconocida · "+(i.expected_format||"formato desconocido")));for(const r of i.relationship_context){card.append(el("p",(r.status==="source_documented"?"Relación documentada: ":"Hipótesis no probada: ")+r.reason));for(const p of r.evidence_refs)card.append(source(p))}out.append(card)}
 out.append(el("h3","Brechas pendientes"));const list=el("ul");for(const g of d.gaps)list.append(el("li",(resources.get(g.resource_id)?.title||"Interfaz")+": "+g.issue));out.append(list,el("p","H1 no ejecuta experimentos ni acredita compatibilidad.","notice"));$("hf-json").disabled=false;$("hf-md").disabled=false;status("Propuesta generada. Revisa las brechas antes de continuar.");
 }catch(e){invalidate();status(e.message)}}
function download(content,name,type){const u=URL.createObjectURL(new Blob([content],{type}));const a=el("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function init(){try{
 const [c,k,a,p]=await Promise.all([read("./data/catalog.json"),read("./data/knowledge-v2.json"),read("./data/atlas.json"),read("./data/hefesto-examples.json")]);
 engine=NexusHefesto.build(c,k,a);resources=new Map(engine.resources.map(r=>[r.id,r]));examples=p.examples;
 for(const e of examples){engine.design(e);$("hf-example").append(option(e.id,e.label))}
 $("hf-controls").disabled=false;refreshResources();render();status(engine.indexed_count+" recursos disponibles. Elige un objetivo.");
 $("hf-search").addEventListener("input",refreshResources);$("hf-load-example").addEventListener("click",loadExample);
 $("hf-add").addEventListener("click",()=>{if(add($("hf-resource").value)){invalidate();render()}else status("Componente duplicado, inválido o límite alcanzado.")});
 $("hf-alt").addEventListener("click",()=>{const id=$("hf-resource").value;if(resources.has(id)&&!components.some(c=>c.resource_id===id)&&!alternatives.includes(id)&&alternatives.length<12){alternatives.push(id);invalidate();render()}});
 $("hf-clear-alts").addEventListener("click",()=>{alternatives=[];invalidate();render()});
 $("hf-add-edge").addEventListener("click",()=>{const from=$("hf-from").value,to=$("hf-to").value;if(!from||!to||from===to||interfaces.length>=24||interfaces.some(i=>i.from_component===from&&i.to_component===to)){status("Interfaz duplicada, inválida o límite alcanzado.");return}interfaces.push({from_component:from,to_component:to,expected_format:$("hf-format").value.trim()||null});$("hf-format").value="";invalidate();render()});
 $("hf-import").addEventListener("change",async()=>{imported=null;$("hf-import-all").disabled=true;try{const file=$("hf-import").files[0];if(!file||file.size>2000000)throw Error("Archivo vacío o superior a 2 MB");imported=engine.importDossier(JSON.parse(await file.text()));$("hf-import-state").textContent=imported.candidate_ids.length+" candidatos reconocidos. "+(imported.revision_matches?"Revisión de catálogo coincidente.":"Revisión distinta; se usa el catálogo actual.")+" Se descartan afirmaciones y fuentes del archivo.";$("hf-import-all").disabled=!imported.candidate_ids.length}catch(e){$("hf-import-state").textContent=e.message}});
 $("hf-import-all").addEventListener("click",()=>{if(!imported)return;for(const id of imported.candidate_ids)add(id);invalidate();render()});
 for(const id of controls)$("hf-"+id).addEventListener("input",invalidate);
 $("hf-generate").addEventListener("click",generate);$("hf-reset").addEventListener("click",()=>{components=[];interfaces=[];alternatives=[];imported=null;for(const id of controls)$("hf-"+id).value="";$("hf-example").value="";$("hf-import").value="";$("hf-import-all").disabled=true;$("hf-import-state").textContent="Sin dossier importado.";invalidate();render();status("Taller reiniciado.")});
 $("hf-json").addEventListener("click",()=>{if(last)download(JSON.stringify(last,null,2)+"\n","nexus-hefesto-design.json","application/json")});
 $("hf-md").addEventListener("click",()=>{if(last)download(engine.markdown(last),"nexus-hefesto-design.md","text/markdown")});
 }catch(_){$("hf-controls").disabled=true;status("No se pudo cargar o validar Hefesto. El catálogo sigue disponible.")}}
init();
})();
