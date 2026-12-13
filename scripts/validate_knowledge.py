#!/usr/bin/env python3
"""Validate and materialize the additive knowledge overlay, entirely offline."""
from __future__ import annotations

import argparse
import datetime
import json
import pathlib
import re
import sys
from urllib.parse import urlsplit

ROOT = pathlib.Path(__file__).resolve().parents[1]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate_node(value, spec, path="$"):
    """Check the deliberately small JSON Schema vocabulary used by this overlay."""
    supported = {"type", "const", "enum", "required", "properties",
                 "additionalProperties", "items", "uniqueItems", "minItems",
                 "minLength", "pattern", "format", "$schema", "$id", "title"}
    require(not set(spec) - supported, f"{path}: unsupported schema keyword")
    if "const" in spec:
        require(value == spec["const"] and type(value) is type(spec["const"]),
                f"{path}: constant mismatch")
    if "enum" in spec:
        require(value in spec["enum"], f"{path}: invalid enum")
    kinds = spec.get("type", [])
    kinds = [kinds] if isinstance(kinds, str) else kinds
    types = {"object": dict, "array": list, "string": str, "null": type(None),
             "integer": int}
    if kinds:
        require(any(type(value) is types[k] for k in kinds), f"{path}: wrong type")
    if isinstance(value, dict) and "properties" in spec:
        props = spec["properties"]
        require(set(spec.get("required", [])) <= set(value), f"{path}: missing fields")
        if spec.get("additionalProperties") is False:
            require(set(value) <= set(props), f"{path}: unexpected fields")
        for key, val in value.items():
            if key in props:
                validate_node(val, props[key], path + "." + key)
    if isinstance(value, list):
        require(len(value) >= spec.get("minItems", 0), f"{path}: too few items")
        if spec.get("uniqueItems"):
            require(len({json.dumps(v, sort_keys=True) for v in value}) == len(value),
                    f"{path}: duplicate items")
        if "items" in spec:
            for i, item in enumerate(value):
                validate_node(item, spec["items"], f"{path}[{i}]")
    if isinstance(value, str):
        require(len(value) >= spec.get("minLength", 0), f"{path}: empty string")
        if "pattern" in spec:
            require(re.search(spec["pattern"], value), f"{path}: pattern mismatch")
        if spec.get("format") == "date":
            require(datetime.date.fromisoformat(value).isoformat() == value,
                    f"{path}: invalid date")
        if spec.get("format") == "uri" or spec.get("pattern") == "^https://":
            parsed = urlsplit(value)
            require(parsed.scheme == "https" and bool(parsed.hostname)
                    and not parsed.username and not parsed.password,
                    f"{path}: invalid source URL")


def read_json(path):
    def no_duplicates(pairs):
        obj = {}
        for k, v in pairs:
            require(k not in obj, f"duplicate JSON key: {k}")
            obj[k] = v
        return obj
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=no_duplicates)


def validate(root=ROOT):
    base = read_json(root / "data/catalog.json")
    overlay = read_json(root / "data/knowledge-v2.json")
    schema = read_json(root / "data/knowledge-v2.schema.json")
    validate_node(overlay, schema)
    require(base["schema_version"] == 1, "unexpected base catalog version")
    resources = base["resources"]
    ids = {r["id"] for r in resources}
    require(len(ids) == len(resources) == base["resource_count"], "base inventory mismatch")
    require(len(resources) >= 395, "Genesis baseline inventory decreased")
    require(all("knowledge" not in r for r in resources), "base field collision")
    require([t["code"] for t in overlay["taxonomy"]] ==
            [f"F{i:02d}" for i in range(1, 9)], "Frontier taxonomy mismatch")
    annotations = {}
    for a in overlay["annotations"]:
        rid = a["resource_id"]
        require(rid in ids and rid not in annotations, f"unknown or duplicate ID: {rid}")
        sources = {s["url"] for s in a["sources"]}
        require(len(sources) == len(a["sources"]), f"duplicate source: {rid}")
        require(a["capabilities"] and a["use_cases"] and a["limitations"],
                f"missing documentary context: {rid}")
        for src in a["sources"]:
            if src["kind"] == "primary_documentation":
                require(re.fullmatch(r"https://github\.com/[^/]+/[^/]+/blob/[0-9a-f]{40}/.+", src["url"])
                        and src["blob_sha"] is not None, f"missing Git revision or blob: {rid}")
            else:
                require(src["kind"] in {"publisher_page", "indexed_publication"}
                        and src["blob_sha"] is None, f"invalid web citation: {rid}")
        require((a["claims_status"] == "indirect_reference_only") ==
                (a["sources"][0]["kind"] == "indexed_publication"), f"wrong evidence scope: {rid}")
        codes = set()
        for tag in a["frontier"]:
            require(tag["code"] not in codes and tag["evidence_url"] in sources,
                    f"duplicate or unsupported Frontier tag: {rid}")
            codes.add(tag["code"])
        for legal in a["legal_context"]:
            require(legal["source_url"] in sources, f"unsupported legal claim: {rid}")
        require("F03" not in codes or bool(a["legal_context"]),
                f"legal restriction lacks jurisdiction/norm: {rid}")
        for rel in a["relations"]:
            require(rel["target_id"] in ids and rel["target_id"] != rid,
                    f"invalid relationship: {rid}")
            require(rel["evidence_url"] in sources, f"unsupported relationship: {rid}")
        annotations[rid] = {k: v for k, v in a.items() if k != "resource_id"}
    require(len(annotations) >= 468, "Documentary coverage decreased")
    resolved = [{**r, "knowledge": annotations.get(r["id"], overlay["defaults"])}
                for r in resources]
    require([{k: v for k, v in r.items() if k != "knowledge"} for r in resolved]
            == resources, "legacy data modified")
    return {
        "schema_version": 2,
        "stage": "resolved_documentary_view_not_rendered",
        "editorial_protocol": overlay["editorial_protocol"],
        "base_source": base["source"],
        "resource_count": len(resolved),
        "documentary_review_count": len(annotations),
        "pending_review_count": len(resolved) - len(annotations),
        "taxonomy": overlay["taxonomy"],
        "resources": resolved,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export", action="store_true", help="write resolved JSON to stdout")
    args = parser.parse_args()
    try:
        result = validate()
        if args.export:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(f"PASS: {result['resource_count']} original records preserved")
            print(f"PASS: {result['documentary_review_count']} documentary reviews; "
                  f"{result['pending_review_count']} pending review")
            print("PASS: eight Frontier dimensions, schema, provenance and references")
            print("NOTE: no external code executed; documentary evidence is not runtime validation")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
