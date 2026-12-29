import json,pathlib,sys,statistics
groups={"4-0":[1],"6-652":[4],"7-0":[3],"7-652":[3],"8-0":[1,3,5],"8-652":[1,5]}
expected={f"R{int(k.split('-')[0]):02}-A{a:02}-"+("DAVI" if k.endswith("-0") else "KING") for k,actions in groups.items() for a in actions}
seen={};dups=[]
for f in pathlib.Path("route-results").rglob("group-summary.json"):
 j=json.loads(f.read_text())
 for x in j["pairs"]:
  if x["id"] in seen:dups.append(x["id"])
  seen[x["id"]]=x
missing=sorted(expected-set(seen));extra=sorted(set(seen)-expected)
for id in missing:seen[id]={"id":id,"status":"NOT_TESTED","measured_pair":False,"measured_repeats":0,"reason":["missing group artifact"]}
pairs=[seen[k] for k in sorted(expected)]
valid=[x for x in pairs if x["measured_pair"]]
counts={k:sum(x["status"]==k for x in pairs) for k in ["PASS","FAIL","HOLD","NOT_TESTED"]}
s={"expected_ids":len(expected),"measured_ids":len(valid),"expected_repeats":len(expected)*2,"measured_repeats":sum(x["measured_repeats"] for x in pairs),"counts":counts,"duplicate_ids":dups,"missing_ids":missing,"extra_ids":extra,"median_p95":statistics.median(x["timing_median"]["p95"] for x in valid) if valid else None,"median_fps":statistics.median(x["timing_median"]["fps"] for x in valid) if valid else None,"pairs":pairs}
pathlib.Path("visual-summary.json").write_text(json.dumps(s,indent=2))
print("D2_FINAL",json.dumps({k:v for k,v in s.items() if k!="pairs"}))
for x in pairs:print("D2_PAIR",x["id"],x["status"],x.get("timing_median"),x.get("sharpness_min"),x["reason"])
if counts["PASS"]!=len(expected) or dups or missing or extra:sys.exit(1)
