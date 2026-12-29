import json,sys,pathlib,statistics
route,pid=map(int,sys.argv[1:]); expected={"4-0":[1],"6-652":[4],"7-0":[3],"7-652":[3],"8-0":[1,3,5],"8-652":[1,5]}[f"{route}-{pid}"]
out=pathlib.Path("out"); p="DAVI" if pid==0 else "KING"
records=[]
for rep in [1,2]:
 f=out/f"rep{rep}"/"summary.json"
 d=json.loads(f.read_text()) if f.exists() else {"pairs":[]}
 records.append({a["id"]:a for a in d["pairs"]})
pairs=[]
for a in expected:
 id=f"R{route:02}-A{a:02}-{p}"
 rs=[r.get(id,{"id":id,"status":"NOT_TESTED","measured_pair":False,"reason":["missing repeat"]}) for r in records]
 valid=[r for r in rs if r["measured_pair"]]; reasons=[f"rep{i+1}: {k}" for i,r in enumerate(rs) for k in r["reason"]]
 status="FAIL" if any(r["status"]=="FAIL" for r in rs) else ("NOT_TESTED" if len(valid)!=2 else ("HOLD" if any(r["status"]=="HOLD" for r in rs) else "PASS"))
 x={"id":id,"route":route,"profile":pid,"action":a,"status":status,"reason":reasons,"measured_pair":len(valid)==2,"measured_repeats":len(valid),"repeats":rs}
 if len(valid)==2:
  rr=[r["metrics"]["ratios"] for r in valid]
  x["timing_median"]={k:statistics.median(r[k] for r in rr) for k in ["fps","p95","video_median","draw_median"]}
  sh=[r.get("sharpness_ratio") for r in valid];x["sharpness_min"]=min(sh) if all(z is not None for z in sh) else None
  same_hard=(all(r["p95"]>1.10 for r in rr) or all(r["fps"]<.90 for r in rr))
  if same_hard:x["status"]="FAIL";x["reason"].append("same-profile sustained >10% in both counterbalanced repetitions")
 pairs.append(x)
summary={"route":route,"profile":pid,"expected":len(expected),"measured_ids":sum(x["measured_pair"] for x in pairs),"measured_repeats":sum(x["measured_repeats"] for x in pairs),"counts":{k:sum(x["status"]==k for x in pairs) for k in ["PASS","FAIL","HOLD","NOT_TESTED"]},"pairs":pairs}
(out/"group-summary.json").write_text(json.dumps(summary,indent=2))
for x in pairs:print("D2_CASE",x["id"],x["status"],x.get("timing_median"),"sharp_min",x.get("sharpness_min"),"reasons",x["reason"])
print("D2_GROUP",json.dumps({k:v for k,v in summary.items() if k!="pairs"}))
