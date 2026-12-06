#!/usr/bin/env python3
"""Offline Atlas validation and deterministic graph export (standard library only)."""
import argparse
import json
from pathlib import Path
from validate_knowledge import validate, read_json, require

ROOT = Path(__file__).resolve().parents[1]

def build(root=ROOT):
    knowledge = validate(root)
    atlas = read_json(root / "data/atlas.json")
    require(set(atlas) == {"schema_version","editorial_protocol","description","editorial_edges"}, "Atlas fields")
    require(atlas["schema_version"] == 1 and atlas["editorial_protocol"] == "EIP-001", "Atlas version")
    resources = knowledge["resources"]
    ids = {r["id"]: r for r in resources}
    require(len(ids) == len(resources) >= 415, "Atlas inventory decreased")
    nodes = [{"id":r["id"],"title":r["title"],"category":r["category"],"kind":"resource","review_status":r["knowledge"]["review_status"]} for r in resources]
    categories = sorted({r["category"] for r in resources})
    nodes += [{"id":"category:"+c,"title":c,"kind":"category","category":c} for c in categories]
    edges = [{"source_id":r["id"],"target_id":"category:"+r["category"],"kind":"category_membership","status":"catalog_metadata","reason":"Categoría registrada en catálogo v1.","evidence":[]} for r in resources]
    def evidence(rid, url):
        sources = [s for s in ids[rid]["knowledge"]["sources"] if s["url"] == url]
        require(len(sources)==1, "Missing primary source: "+rid)
        return {"resource_id":rid,"url":url,"blob_sha":sources[0]["blob_sha"]}
    seen = set()
    for r in resources:
        for rel in r["knowledge"]["relations"]:
            target = rel["target_id"]
            key = (r["id"],target,rel["kind"])
            require(key not in seen, "Duplicate explicit relation")
            seen.add(key)
            edges.append({"source_id":r["id"],"target_id":target,"kind":rel["kind"],"status":"source_documented","reason":rel["reason"],"evidence":[evidence(r["id"],rel["evidence_url"])]})
    hypotheses = atlas["editorial_edges"]
    require(isinstance(hypotheses,list) and len(hypotheses)>=35,"Atlas seed coverage decreased")
    pairs=set()
    for e in hypotheses:
        require(set(e)=={"source_id","target_id","kind","status","reason","evidence"},"Atlas edge fields")
        a,b=e["source_id"],e["target_id"]
        require(a in ids and b in ids and a!=b,"Invalid Atlas endpoint")
        require(e["kind"]=="editorial_complementarity" and e["status"]=="hypothesis_not_tested","Hypothesis status changed")
        require(isinstance(e["reason"],str) and e["reason"].strip(),"Empty reason")
        pair=tuple(sorted([a,b]))
        require(pair not in pairs,"Duplicate editorial pair")
        pairs.add(pair)
        refs=e["evidence"]
        require(isinstance(refs,list) and len(refs)==2 and {p["resource_id"] for p in refs}=={a,b},"Both sources required")
        for p in refs:
            require(p==evidence(p["resource_id"],p["url"]),"Source provenance mismatch")
        edges.append(e)
    stats={"resources":len(resources),"categories":len(categories),"nodes":len(nodes),"membership":len(resources),"documented":len(seen),"hypotheses":len(hypotheses),"cross_category":sum(ids[e["source_id"]]["category"]!=ids[e["target_id"]]["category"] for e in hypotheses)}
    return {"schema_version":1,"editorial_protocol":"EIP-001","stats":stats,"nodes":nodes,"edges":edges}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export",action="store_true")
    args=parser.parse_args()
    graph=build()
    if args.export:
        print(json.dumps(graph,ensure_ascii=False,indent=2))
    else:
        print("PASS Atlas:",json.dumps(graph["stats"],ensure_ascii=False))
        print("NOTE: membership is metadata; hypotheses are not tested integrations.")
if __name__=="__main__":
    main()
