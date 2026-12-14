"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const node = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  const norm = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const safeLink = (url, label) => {
    try {
      const parsed = new URL(url);
      if (!["https:","http:"].includes(parsed.protocol) || parsed.username || parsed.password) return node("span","Enlace no disponible");
      const a = node("a",label);
      a.href=parsed.href; a.target="_blank"; a.rel="noopener noreferrer";
      return a;
    } catch (_) { return node("span","Enlace no disponible"); }
  };
  const read = async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error("HTTP "+response.status);
    return response.json();
  };
  const statusLabel = x => x.sources[0]?.kind==="indexed_publication"?"Referencia indirecta":x.review_status==="documentary_review"?"Revisión documental":"Pendiente de revisión";
  let rows=[], labels=new Map(), limit=24, selected=null;
  const canShare=typeof NexusReference!=="undefined";
  function clearFilters(){
    for(const id of filters)$(id).value=id==="query"?"":"all";
    limit=24;
  }
  function leaveCard(){
    if(selected===null)return;
    selected=null;
    history.replaceState(history.state,"",location.pathname+location.search);
  }
  function readLink(){
    if(!location.hash.startsWith("#ficha=")&&!selected)return;
    clearFilters();
    const code=location.hash.slice(7);
    selected=null;
    if(location.hash.startsWith("#ficha=")){
      const hits=canShare&&/^[0-9a-f]{8}$/.test(code)?rows.filter(r=>NexusReference.key(r.id)===code):[];
      selected=hits.length===1?hits[0]:false;
    }
    render();
    $("results").focus({preventScroll:true});
    $("results").scrollIntoView({block:"start"});
  }
  const filters = ["query","status","frontier","category","evidence","rights"];
  function list(parent, title, values) {
    if (!values?.length) return;
    parent.append(node("h3",title));
    const ul=node("ul");
    for (const value of values) ul.append(node("li",value));
    parent.append(ul);
  }
  function card(r) {
    const article=node("article",undefined,"card"), k=r.knowledge;
    article.append(node("span",statusLabel(k),"badge"+(k.review_status==="pending_review"?" pending":"")));
    for (const f of k.frontier) article.append(node("span",f.code+" · "+labels.get(f.code),"badge"));
    article.append(node("h3",r.title),node("p",r.description),node("p","Categoría: "+r.category+" · "+r.tags.join(", "),"muted"));
    article.append(node("p","Nivel "+r.technical_level+" · "+(r.license||"Licencia sin confirmar"),"muted"));
    const uses=k.use_cases.length?k.use_cases:r.use_cases;
    if(uses?.length)article.append(node("p","Ejemplo · "+uses[0]));
    if(r.usage_notice)article.append(node("p",r.usage_notice,"muted"));
    const details=node("details");
    if(selected)details.open=true;
    details.append(node("summary","Evidencia, contexto y limitaciones"));
    const shown=new Set([r.description,r.usage_notice,uses?.[0]]);
    function unique(title,values){
      const items=(values||[]).filter(x=>x&&!shown.has(x)&&shown.add(x));
      list(details,title,items);
    }
    if(!k.sources.length)details.append(node("p","Falta una fuente suficiente para confirmar la descripción histórica.","muted"));
    unique("Capacidades",k.capabilities.length?k.capabilities:r.capabilities);
    unique("Otros usos",uses);
    unique("Requisitos",r.prerequisites);
    unique("Limitaciones",[r.limitations,...k.limitations,k.application_risk]);
    unique("Acceso y mantenimiento",[k.access_context||r.access_model,k.maturity]);
    details.append(node("p","Contexto jurídico: "+(k.legal_context.length?"Consultar fuentes específicas abajo.":"No evaluado.")));
    for(const legal of k.legal_context){details.append(node("p",legal.jurisdiction+" · "+legal.norm+" · "+legal.as_of+" · "+legal.scope),safeLink(legal.source_url,"Fuente jurídica ↗"))}
    if(k.social_acceptance)details.append(node("p","Aceptación social · "+k.social_acceptance));
    for(const f of k.frontier){details.append(node("h3",f.code+" · "+labels.get(f.code)),node("p",f.reason),safeLink(f.evidence_url,"Evidencia de la clasificación ↗"))}
    if(k.sources.length){
      details.append(node("h3","Fuentes consultadas"));
      for(const s of k.sources){
        const label=s.blob_sha?"Documento primario ↗":s.kind==="indexed_publication"?"Referencia indirecta ↗":"Página del editor ↗";
        details.append(safeLink(s.url,label),node("p",s.reviewed_on+" · "+s.scope+(s.blob_sha?" · Blob "+s.blob_sha:""),"muted"));
      }
    }
    const terms=r.sharing?.rights_sources||[];
    if(terms.length){
      const links=node("div",undefined,"rights-links");
      links.append(node("h3","Condiciones de uso"));
      terms.forEach((url,i)=>links.append(safeLink(url,"Consultar condiciones"+(terms.length>1?" "+(i+1):"")+" ↗")));
      details.append(links);
    }
    for(const u of r.evidence_urls||[]){
      if(terms.includes(u))continue;
      if(u!==r.source_url&&!k.sources.some(s=>s.url===u))details.append(safeLink(u,"Referencia adicional ↗"));
    }
    if(canShare)NexusReference.append(article,{
      id:r.id,title:r.title,description:r.description,example:r.use_cases[0],sharing:r.sharing,
      document:k.sources[0]?.url,reviewed:k.sources[0]?.reviewed_on,evidenceKind:k.sources[0]?.kind,
      caution:r.usage_notice,license:r.license
    });
    article.append(details,safeLink(r.source_url,"Consultar fuente original ↗"));
    return article;
  }
  function render(){
    const words=norm($("query").value.trim()).split(/\s+/).filter(Boolean);
    const status=$("status").value,frontier=$("frontier").value,category=$("category").value;
    const rights=$("rights").value;
    const found=selected===false?[]:selected?[selected]:rows.filter(r=>{
      const k=r.knowledge;
      if(rights==="reviewed"&&!r.sharing)return false;
      if(rights!=="reviewed"&&rights!=="all"&&rights!==r.sharing?.rights_status)return false;
      if($("evidence").value!=="all"&&k.sources[0]?.kind!==$("evidence").value)return false;
      if(status!=="all"&&k.review_status!==status)return false;
      if(frontier==="none"&&k.frontier.length)return false;
      if(!["all","none"].includes(frontier)&&!k.frontier.some(f=>f.code===frontier))return false;
      if(category!=="all"&&r.category!==category)return false;
      const hay=norm([r.title,r.description,r.category,r.license,r.sharing?.credit,r.sharing?.guidance,...r.tags,...(r.capabilities||[]),...(r.use_cases||[]),...k.capabilities,...k.use_cases,...k.limitations,...k.frontier.map(f=>f.code+" "+labels.get(f.code)+" "+f.reason)].join(" "));
      return words.every(w=>hay.includes(w));
    });
    $("cards").replaceChildren(...found.slice(0,limit).map(card));
    $("state").textContent=found.length?found.length+(found.length===1?" resultado":" resultados")+" · mostrando "+Math.min(limit,found.length):"Sin coincidencias. Ajusta la búsqueda o los filtros.";
    $("cards").classList.toggle("focused",Boolean(selected));
    $("back-to-list").hidden=selected===null;
    $("results").textContent=selected?"Ficha de UnRepo":"Resultados";
    if(selected)$("state").textContent=selected.title;
    if(selected===false)$("state").textContent="No se encontró la ficha. Puedes volver al catálogo y buscar por título.";
    $("more").hidden=found.length<=limit;
    $("more").textContent="Mostrar más ("+Math.max(0,found.length-limit)+" restantes)";
  }
  async function init(){
    try{
      const [base,overlay]=await Promise.all([read("./data/catalog.json"),read("./data/knowledge-v2.json")]);
      if(base.schema_version!==1||overlay.schema_version!==2||!Array.isArray(base.resources)||base.resource_count!==base.resources.length||!Array.isArray(overlay.annotations)||!Array.isArray(overlay.taxonomy))throw Error("Esquema incompatible");
      const ids=new Set(base.resources.map(r=>r.id)), annotations=new Map();
      if(ids.size!==base.resources.length)throw Error("Identificadores duplicados");
      for(const a of overlay.annotations){if(!ids.has(a.resource_id)||annotations.has(a.resource_id))throw Error("Anotación inválida");annotations.set(a.resource_id,a)}
      labels=new Map(overlay.taxonomy.map(f=>[f.code,f.label]));
      rows=base.resources.map(r=>({...r,knowledge:annotations.get(r.id)||overlay.defaults}));
      $("total").textContent=rows.length;
      $("reviewed").textContent=annotations.size;
      $("pending").textContent=rows.length-annotations.size;
      for(const t of overlay.taxonomy){
        const opt=node("option",t.code+" · "+t.label);opt.value=t.code;$("frontier").append(opt);
        const block=node("div");block.append(node("strong",t.code+" · "+t.label),node("small",t.criterion));$("taxonomy").append(block);
      }
      for(const c of [...new Set(rows.map(r=>r.category))].sort()){const opt=node("option",c);opt.value=c;$("category").append(opt)}
      for(const id of filters)$(id).addEventListener(id==="query"?"input":"change",()=>{leaveCard();limit=24;render()});
      for(const id of ["reset","back-to-list"])$(id).addEventListener("click",()=>{
        leaveCard();clearFilters();render();$("query").focus();
      });
      window.addEventListener("hashchange",readLink);
      $("more").addEventListener("click",()=>{limit+=24;render()});
      if(location.hash.startsWith("#ficha="))readLink();else render();
    }catch(_){
      $("state").textContent="No se pudo cargar o validar el catálogo. Intenta recargar; el directorio original sigue disponible.";
      for(const id of [...filters,"reset"])$(id).disabled=true;
    }finally{$("results-section").setAttribute("aria-busy","false")}
  }
  init();
})();
