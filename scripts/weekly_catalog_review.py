"""Read the existing catalog and its last cache. Never fetch, publish or add entries."""
from collections import Counter
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re

from validate_knowledge import validate

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "artifacts" / "catalog-review"


def inspect(snapshot, cache, today):
    items = []
    for r in snapshot["resources"]:
        annotation = r["knowledge"]
        src = next(iter(annotation["sources"]), {})
        kind = src.get("kind", "pending_review")
        actions = []
        if kind == "pending_review":
            actions.append("Completar el contraste documental")
        if kind == "indexed_publication":
            actions.append("Contrastar con la fuente directa")
        if src and (today - date.fromisoformat(src["reviewed_on"])).days >= 90:
            actions.append("Renovar la revisión documental")
        # The daily cache is keyed by the original ID. The canonical URL can change.
        match = re.fullmatch(r"https://github\.com/([^/]+/[^/?#]+)/?", r["id"], re.I)
        data = cache["repos"].get(match[1].lower(), {}) if match else {}
        if match:
            state = data.get("status", "missing")
            if state != "available":
                actions.append("Revisar la disponibilidad en GitHub (" + state + ")")
            if not data.get("checked_at") or (today - date.fromisoformat(data["checked_at"][:10])).days > 7:
                actions.append("Actualizar la consulta de GitHub")
        sharing = r.get("sharing", {})
        status = sharing.get("rights_status")
        if status == "pending":
            actions.append("Comprobar condiciones de uso antes de reutilizar")
        elif status == "partial":
            actions.append("Completar el alcance de los permisos por componente")
        if sharing and (today - date.fromisoformat(sharing["checked_on"])).days >= 90:
            actions.append("Renovar la revisión de condiciones de uso")
        items.append({
            "id": r["id"], "title": r["title"], "destination": r["source_url"],
            "example": r["use_cases"][0], "source": src or None, "kind": kind,
            "github_cache": data.get("status"), "checked_at": data.get("checked_at"),
            "rights_status": status, "rights_sources": sharing.get("rights_sources", []),
            "notice": r["usage_notice"], "actions": actions,
        })
    if len({x["id"] for x in items}) != snapshot["resource_count"]:
        raise ValueError("Missing or duplicate review rows")
    ordered = sorted((item for item in items if item["actions"]), key=lambda r: (
        r["kind"] != "pending_review",
        r["github_cache"] not in ("not_verified", "disabled", "missing"),
        r["kind"] != "indexed_publication", -len(r["actions"]), r["id"]))
    return {"date": today.isoformat(), "cache_as_of": cache["generated_at"],
            "automatic_publication": False, "count": len(items), "kinds": dict(Counter(x["kind"] for x in items)),
            "action_counts": dict(Counter(action for x in items for action in x["actions"])),
            "priority": ordered[:5], "reviews": items}


def main():
    cache = json.loads((ROOT / "data/github-metadata.json").read_text(encoding="utf-8"))
    if cache.get("schema") != 1 or not cache["repos"]:
        raise ValueError("Invalid GitHub metadata cache")
    report = inspect(validate(ROOT), cache, datetime.now(timezone.utc).date())
    OUTPUT.mkdir(parents=True, exist_ok=True)
    summary = [f"## Revisión semanal de {report['count']} fichas", "",
               "Datos locales del catálogo. Última actualización de metadatos de GitHub el " + report["cache_as_of"],
               "La revisión identifica pendientes y no acredita funcionamiento.", "", "### Acciones por revisar", ""]
    for action, count in report["action_counts"].items():
        summary.append(f"- {action} · {count}")
    summary.extend(["", "### Próximas fichas para revisión humana", ""])
    for item in report["priority"]:
        summary.append("- " + item["title"] + " — " + ". ".join(item["actions"]))
    (OUTPUT / "summary.md").write_text("\n".join(summary) + "\n", encoding="utf-8")
    (OUTPUT / "reviews.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\n".join(summary))


if __name__ == "__main__":
    main()
