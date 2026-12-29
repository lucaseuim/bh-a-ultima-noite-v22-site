import json,pathlib,sys,statistics
root=pathlib.Path("route-results")
expected={f"R{r:02}-A{a:02}-{p}" for r,actions in {4:[1],5:[1,5],6:[2,4],7:[3],8:[1,3,5],9:[3]}.items() for a in actions for p in ["DAVI","KING"]}
seen={};dupes=[];routes={}
for f in root.rglob("summary.json"):
 d=json.loads(f.read_text());routes[d["route"]]=d
 for pair in d["pairs"]:
  if pair["id"] in seen:dupes.append(pair["id"])
  seen[pair["id"]]=pair
missing=sorted(expected-set(seen));extra=sorted(set(seen)-expected)
for id in missing:seen[id]={"id":id,"status":"NOT_TESTED","measured_pair":False,"reason":["missing route artifact"]}
pairs=[seen[k] for k in sorted(expected)]
counts={k:sum(p["status"]==k for p in pairs) for k in ["PASS","FAIL","HOLD","NOT_TESTED"]}
valid=[p for p in pairs if p["measured_pair"]]
r={"expected":len(expected),"unique_reported":len(seen)-len(missing),"measured_pairs":len(valid),"counts":counts,"duplicate_ids":dupes,"unexpected_ids":extra,"missing_ids":missing,"p95_ratio_median":statistics.median([p["metrics"]["ratios"]["p95"] for p in valid]) if valid else None,"fps_ratio_median":statistics.median([p["metrics"]["ratios"]["fps"] for p in valid]) if valid else None,"pairs":pairs}
pathlib.Path("visual-summary.json").write_text(json.dumps(r,indent=2))
print("VISUAL_FINAL",json.dumps({k:v for k,v in r.items() if k!="pairs"}))
for p in pairs:
 print("VISUAL_PAIR",p["id"],p["status"],"measured",p["measured_pair"],"sharpness",p.get("sharpness_ratio"),"reason",p.get("reason"))
if counts["PASS"]!=20 or dupes or extra or missing:sys.exit(1)
