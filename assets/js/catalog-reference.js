"use strict";
// Stable key derived only from the preserved favorite ID. Both views resolve
// links against their own inventory. Never follow an address from the hash.
const NexusReference = (() => {
  function key(id) {
    let hash = 2166136261;
    for (const ch of id) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  function url(id) {
    const link = new URL("./frontier.html", location.href);
    link.hash = "ficha=" + key(id);
    return link.href;
  }
  const labels = {
    pending: "Permisos por confirmar",
    partial: "Condiciones parciales",
    documented: "Condiciones documentadas para el alcance indicado"
  };
  function reference(r) {
    const s = r.sharing;
    const scope = !r.reviewed ? "Contenido pendiente de revisión" :
      (r.evidenceKind === "indexed_publication" ? "Referencia indirecta" : "Revisión documental") + " · " + r.reviewed;
    return [
      r.title + " · UnRepo Nexus",
      r.description,
      "Ejemplo · " + r.example,
      "Fuente · " + (s?.credit || new URL(r.document || r.id).hostname) + " · " + scope,
      "Precaución · " + r.caution,
      (s ? labels[s.rights_status] : "Condiciones de uso") + " · " + r.license,
      s?.guidance,
      "Ficha y fuentes · " + url(r.id)
    ].filter(Boolean).join("\n\n");
  }
  function append(parent, r) {
    const box = document.createElement("div");
    box.className = "nx-reference";
    const s = r.sharing;
    if (s) {
      const heading = document.createElement("strong");
      heading.textContent = "Cómo compartir · " + s.credit;
      const note = document.createElement("p");
      note.textContent = s.guidance;
      const scope = document.createElement("small");
      scope.textContent = labels[s.rights_status] + " · " + s.checked_on;
      box.append(heading, note, scope);
    }
    const row = document.createElement("div");
    const link = document.createElement("a");
    link.className = "nx-permalink";
    link.href = url(r.id);
    link.textContent = "Enlace a la ficha";
    link.setAttribute("aria-label", "Enlace a la ficha de " + r.title);
    row.append(link);
    if (r.example && r.caution) {
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "btn nx-copy-reference";
      copy.textContent = "Copiar ficha";
      copy.setAttribute("aria-label", "Copiar ficha de " + r.title);
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      const area = document.createElement("textarea");
      area.readOnly = true;
      area.hidden = true;
      area.rows = 6;
      area.setAttribute("aria-label", "Ficha para copiar manualmente");
      copy.addEventListener("click", async () => {
        const content = reference(r);
        try {
          await navigator.clipboard.writeText(content);
          area.hidden = true;
          status.textContent = "Ficha copiada con su enlace y precauciones.";
        } catch (_) {
          status.textContent = "Selecciona y copia el texto de la ficha.";
          area.value = content;
          area.hidden = false;
          area.focus();
          area.select();
        }
      });
      row.append(copy, status, area);
    }
    box.append(row);
    parent.append(box);
  }
  return { key, url, append };
})();
