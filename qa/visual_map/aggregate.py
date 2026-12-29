import json,pathlib,sys,statistics
expected={"R06-A04-KING","R08-A01-DAVI"}
blocks={"ABBA","BAAB"}
seen={};duplicates=[];unexpected=[]
for f in pathlib.Path("route-results").rglob("group-summary.json"):
 j=json.loads(f.read_text());block=j["block"]
 for x in j["pairs"]:
  k=(x["id"],block)
  if k in seen:duplicates.append(k)
  if x["id"] not in expected or block not in blocks:unexpected.append(k)
  seen[k]=x
historical={
 "R06-A04-KING":{"status":"HOLD","reason":"D2 rep2 software timing >5% regression","D2_median_p95":1.01684729303833,"D2_median_fps":1.0420528870531789},
 "R08-A01-DAVI":{"status":"HOLD","reason":"D2 rep1 software timing >5% regression","D2_median_p95":1.0069057304205178,"D2_median_fps":1.0673965629270463}}
pairs=[];missing=[]
for id in sorted(expected):
 rs=[]
 for block in sorted(blocks):
  if (id,block) not in seen:missing.append((id,block))
  x=seen.get((id,block),{"id":id,"status":"NOT_TESTED","measured_pair":False,"measured_repeats":0,"reason":["missing block artifact"]})
  rs.append({"block":block,**x})
 valid=[x for x in rs if x["measured_pair"]]
 status="FAIL" if any(x["status"]=="FAIL" for x in rs) else ("NOT_TESTED" if len(valid)!=2 else ("HOLD" if any(x["status"]=="HOLD" for x in rs) else "PASS"))
 x={"id":id,"status":status,"historical_D2":historical[id],"measured_id":len(valid)==2,"measured_repeats":sum(r["measured_repeats"] for r in rs),"blocks":rs}
 raw=[rep for r in rs for rep in r.get("repeats",[]) if rep.get("measured_pair")]
 if len(raw)==4:
  x["p95_ratios"]=[r["metrics"]["ratios"]["p95"] for r in raw];x["fps_ratios"]=[r["metrics"]["ratios"]["fps"] for r in raw]
  x["median_p95"]=statistics.median(x["p95_ratios"]);x["median_fps"]=statistics.median(x["fps_ratios"])
  sh=[r.get("sharpness_ratio") for r in raw];x["sharpness_min"]=min(sh) if all(v is not None for v in sh) else None
 pairs.append(x)
counts={k:sum(x["status"]==k for x in pairs) for k in ["PASS","FAIL","HOLD","NOT_TESTED"]}
s={"expected_ids":2,"measured_ids":sum(x["measured_id"] for x in pairs),"expected_repeats":8,"measured_repeats":sum(x["measured_repeats"] for x in pairs),"counts":counts,"duplicate_blocks":duplicates,"missing_blocks":missing,"unexpected_blocks":unexpected,"historical_D2_run":52573351532,"pairs":pairs}
pathlib.Path("visual-summary.json").write_text(json.dumps(s,indent=2))
print("D2_RESOLUTION_FINAL",json.dumps({k:v for k,v in s.items() if k!="pairs"}))
for x in pairs:print("D2_RESOLUTION_ID",x["id"],x["status"],"p95",x.get("p95_ratios"),"fps",x.get("fps_ratios"),"sharp_min",x.get("sharpness_min"),"blocks",[(r["block"],r["status"],r["reason"]) for r in x["blocks"]],"historical",x["historical_D2"])
if counts["PASS"]!=2 or missing or duplicates or unexpected:sys.exit(1)
