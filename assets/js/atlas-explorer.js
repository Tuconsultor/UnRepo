"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
  const svg=(tag,attrs,text)=>{const el=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(text!==undefined)el.textContent=text;return el};
  const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const labels={catalog_metadata:"Categoría del catálogo",source_documented:"Relación documentada",hypothesis_not_tested:"Hipótesis no probada"};
  const colors={catalog_metadata:"#8da5c2",source_documented:"#58e5e0",hypothesis_not_tested:"#f6d58a"};
  let nodes=new Map(),edges=[],adj=new Map(),selected=null,limit=12,edgeLimit=12;
  const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error("HTTP "+r.status);return r.json()};
  const sourceLink=(url,label)=>{try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)throw Error();const a=node("a",label);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";return a}catch(_){return node("span","Fuente no disponible")}};
  function choose(id,focus=false){if(!nodes.has(id))return;selected=id;edgeLimit=12;renderChoices();renderGraph();if(focus)$("atlas-title").focus()}
  function renderChoices(){
    const words=norm($("atlas-query").value).trim().split(/\s+/).filter(Boolean);
    const matches=[...nodes.values()].filter(n=>words.every(w=>n.search.includes(w)));
    $("atlas-match").textContent=matches.length+" nodos · "+Math.min(limit,matches.length)+" visibles";
    $("atlas-choices").replaceChildren(...matches.slice(0,limit).map(n=>{const b=node("button",n.title+(n.kind==="category"?" · categoría":""),"btn");b.type="button";b.setAttribute("aria-pressed",String(n.id===selected));b.addEventListener("click",()=>choose(n.id,true));return b}));
    $("atlas-more").hidden=matches.length<=limit;
  }
  const neighbor=e=>e.source_id===selected?e.target_id:e.source_id;
  const short=(text,n=24)=>text.length>n?text.slice(0,n-1)+"…":text;
  function renderGraph(){
    const current=nodes.get(selected);if(!current)return;
    const mode=$("atlas-mode").value;
    const links=(adj.get(selected)||[]).filter(e=>mode==="all"||e.status===mode).sort((a,b)=>Number(a.status==="catalog_metadata")-Number(b.status==="catalog_metadata"));
    $("atlas-title").textContent=current.title;
    $("atlas-state").textContent=links.length+" conexiones · "+(current.kind==="category"?"categoría temática":current.reviewed?"revisión documental disponible":"revisión documental pendiente");
    const g=$("atlas-graph");g.replaceChildren();
    const positions=links.slice(0,8).map((e,i,arr)=>{const t=-Math.PI/2+2*Math.PI*i/arr.length;return {e,x:350+235*Math.cos(t),y:215+155*Math.sin(t)}});
    for(const {e,x,y} of positions){const line=svg("line",{x1:350,y1:215,x2:x,y2:y,stroke:colors[e.status],"stroke-width":2,opacity:.85});if(e.status==="hypothesis_not_tested")line.setAttribute("stroke-dasharray","7 5");g.append(line)}
    const center=svg("g",{});center.append(svg("rect",{x:245,y:186,width:210,height:58,rx:10,fill:"#16414c",stroke:"#58e5e0","stroke-width":2}),svg("text",{x:350,y:220,"text-anchor":"middle",fill:"#f2f6ff","font-size":13,"font-weight":"bold"},short(current.title,29)),svg("title",{},current.title));g.append(center);
    for(const {e,x,y} of positions){const n=nodes.get(neighbor(e));const group=svg("g",{"data-neighbor":n.id,cursor:"pointer"});group.append(svg("rect",{x:x-91,y:y-23,width:182,height:46,rx:8,fill:"#192538",stroke:colors[e.status]}),svg("text",{x,y:y+4,"text-anchor":"middle",fill:"#f2f6ff","font-size":12},short(n.title)),svg("title",{},n.title+" · "+labels[e.status]));group.addEventListener("click",()=>choose(n.id,true));g.append(group)}
    $("atlas-links").replaceChildren(...links.slice(0,edgeLimit).map(e=>{
      const n=nodes.get(neighbor(e)),card=node("article",undefined,"edge");
      card.append(node("span",labels[e.status],"pill"),node("h3",n.title),node("p",e.reason));
      if(e.status==="source_documented")card.append(node("p","Dirección documental: "+nodes.get(e.source_id).title+" → "+nodes.get(e.target_id).title+" · "+e.kind,"muted"));
      if(e.status==="hypothesis_not_tested")card.append(node("p","Fuentes de capacidades; no prueban la integración.","muted"));
      for(const p of e.evidence){card.append(sourceLink(p.url,"Fuente de "+nodes.get(p.resource_id).title+" ↗"),node("p","Blob: "+p.blob_sha,"muted"))}
      if(n.kind==="resource")card.append(sourceLink(n.destination,"Recurso original ↗"));
      const b=node("button","Explorar "+n.title,"btn");b.type="button";b.addEventListener("click",()=>choose(n.id,true));card.append(b);return card
    }));
    if(!links.length)$("atlas-links").append(node("p","No hay conexiones de este tipo. Prueba otro filtro.","muted"));
    $("atlas-more-edges").hidden=links.length<=edgeLimit;
  }
  async function init(){
    try{
      const [catalog,knowledge,atlas]=await Promise.all([read("./data/catalog.json"),read("./data/knowledge-v2.json"),read("./data/atlas.json")]);
      if(catalog.schema_version!==1||knowledge.schema_version!==2||atlas.schema_version!==1||atlas.editorial_protocol!=="EIP-001"||catalog.resources.length!==catalog.resource_count)throw Error("Versiones de datos incompatibles");
      const anns=new Map(knowledge.annotations.map(a=>[a.resource_id,a]));
      if(anns.size!==knowledge.annotations.length)throw Error("Anotaciones duplicadas");
      for(const r of catalog.resources){if(nodes.has(r.id))throw Error("ID duplicado");const a=anns.get(r.id);nodes.set(r.id,{id:r.id,destination:r.source_url,title:r.title,category:r.category,kind:"resource",reviewed:!!a,search:norm([r.title,r.description,r.category,...r.tags,...(a?.capabilities||[])].join(" "))})}
      for(const id of anns.keys())if(!nodes.has(id))throw Error("Anotación huérfana");
      for(const category of [...new Set(catalog.resources.map(r=>r.category))].sort())nodes.set("category:"+category,{id:"category:"+category,title:category,category,kind:"category",search:norm(category)});
      const add=e=>{if(!nodes.has(e.source_id)||!nodes.has(e.target_id)||e.source_id===e.target_id)throw Error("Relación inválida");edges.push(e);for(const id of [e.source_id,e.target_id]){if(!adj.has(id))adj.set(id,[]);adj.get(id).push(e)}};
      const primary=(id,url)=>{const s=anns.get(id)?.sources.find(s=>s.url===url);if(!s)throw Error("Fuente no registrada");return {resource_id:id,url,blob_sha:s.blob_sha}};
      for(const r of catalog.resources){add({source_id:r.id,target_id:"category:"+r.category,status:"catalog_metadata",reason:"Categoría registrada en catálogo v1.",evidence:[]});for(const rel of anns.get(r.id)?.relations||[])add({source_id:r.id,target_id:rel.target_id,status:"source_documented",kind:rel.kind,reason:rel.reason,evidence:[primary(r.id,rel.evidence_url)]})}
      const seen=new Set();
      for(const e of atlas.editorial_edges){const pair=[e.source_id,e.target_id].sort().join("|");if(seen.has(pair)||e.status!=="hypothesis_not_tested"||e.kind!=="editorial_complementarity"||e.evidence.length!==2||new Set(e.evidence.map(p=>p.resource_id)).size!==2||!e.evidence.every(p=>[e.source_id,e.target_id].includes(p.resource_id)&&primary(p.resource_id,p.url).blob_sha===p.blob_sha))throw Error("Hipótesis inválida");seen.add(pair);add(e)}
      $("atlas-resources").textContent=catalog.resource_count;
      $("atlas-docs").textContent=edges.filter(e=>e.status==="source_documented").length;
      $("atlas-hyp").textContent=atlas.editorial_edges.length;
      $("atlas-query").addEventListener("input",()=>{limit=12;renderChoices()});
      $("atlas-more").addEventListener("click",()=>{limit+=12;renderChoices()});
      $("atlas-more-edges").addEventListener("click",()=>{edgeLimit+=12;renderGraph()});
      $("atlas-mode").addEventListener("change",()=>{edgeLimit=12;renderGraph()});
      choose(atlas.editorial_edges[0]?.source_id||catalog.resources[0].id);
    }catch(_){$("atlas-state").textContent="No se pudo cargar o validar Atlas. El catálogo original sigue disponible.";for(const id of ["atlas-query","atlas-mode","atlas-more","atlas-more-edges"])$(id).disabled=true}
  }
  init();
})();
