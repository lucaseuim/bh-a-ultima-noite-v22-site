import json, pathlib, math, sys
import numpy as np
from PIL import Image
route=int(sys.argv[1]);out=pathlib.Path("out");out.mkdir(exist_ok=True)
profiles={"DAVI":0,"KING":652}
selected={7:[1,5],8:[4],9:[3]}[route]
pairs=[];records={}
def load(v,p):
 f=out/v/p/"result.json"
 if not f.exists():return {}
 j=json.loads(f.read_text());return {x["id"]:x for x in j["results"]}
def rois(a,route,state):
 if route==6 and a==5:return [(.16,.30,.60,.68)]
 if route==2 and a==5:return [(.25,.22,.75,.72)]
 if route==1 and a==4:return [(.40,.24,.60,.54)]
 if route==10 and a in [2,3]:return [(.27,.23,.73,.67)]
 if state.get("perspectiva")==3 or state.get("jato_view")==3:
  return [(.22,.24,.42,.68),(.58,.24,.78,.68)]
 return [(.25,.25,.75,.70)]
def gpu_clear(s):
 return bool(s) and s.get("saida")==False and s.get("panel")==False and s.get("viewport_disabled")==False and s.get("mask",0)!=0 and s.get("active_mask",0)!=0
def metadata_ok(rec,route,action):
 sync=rec.get("sync_action_calls")
 if not isinstance(sync,list) or not all(isinstance(x.get("sync_call_wall_us"),int) and x["sync_call_wall_us"]>=0 for x in sync):return False
 if rec.get("sync_action_call_total_us")!=sum(x["sync_call_wall_us"] for x in sync):return False
 if not (rec.get("route_until_ready_elapsed_us",-1)>=rec.get("route_action_elapsed_us",-1)>=rec["sync_action_call_total_us"]):return False
 if rec.get("state",{}).get("gpu_ready")!=True or len(rec.get("frame_states",[]))!=2 or not all(s.get("gpu_ready")==True for s in rec["frame_states"]):return False
 if (route,action) not in {(7,1),(7,5),(8,4)}:return True
 samples=rec.get("samples",[]);trace=rec.get("gpu_mask_trace",[])
 indices=[t.get("sample_index") for t in trace]
 expected=[i for i,s in enumerate(samples) if s.get("gpu_masked")==True]
 if indices!=expected or len(indices)!=rec.get("gpu_masked_frames") or not all(isinstance(i,int) and 0<=i<len(samples) for i in indices):return False
 if not all(abs(float(t.get("ms",-1))-float(samples[i]["ms"]))<.001 and isinstance(t.get("before"),dict) and isinstance(t.get("after"),dict) for i,t in zip(indices,trace)):return False
 return abs(float(rec.get("gpu_masked_ms",-1))-sum(float(t["ms"]) for t in trace))<.01
def readiness_ok(rec,route,action):
 labels={(7,1):["ap saída preparação","ap entrada","ap pós-entrada corredor"],(7,5):["ap retorno rua"],(8,4):["delegacia retorno rua"]}.get((route,action))
 if labels is None:return True
 proof=rec.get("transition_proof",[])
 pose=rec.get("pose",{})
 shots=rec.get("frame_states",[])
 return ([t.get("label") for t in proof]==labels
   and all(t.get("ready")==True and t.get("ready_frames",0)>=8 and 0<=t.get("camera_distance",99)<=6 and t.get("elapsed_ms",-1)>=0 and gpu_clear(t.get("gpu_after",{})) for t in proof)
   and rec.get("state",{}).get("gpu_ready")==True and len(shots)==2 and all(s.get("gpu_ready")==True for s in shots)
   and gpu_clear(rec.get("gpu_end",{})) and rec.get("gpu_masked_frames")==len(rec.get("gpu_mask_trace",[]))
   and rec.get("actual_ready_pose")==True and pose.get("qa_ready_pose")==True
   and bool(pose.get("clip")) and pose["clip"]==rec.get("actual_ready_pose_clip"))
def camera_match(a,b):
 sa=a.get("state",{});sb=b.get("state",{})
 if not sa or not sb:return False,"missing state"
 def dist(k):
  x,y=sa.get(k,[]),sb.get(k,[])
  if len(x)!=len(y) or not x:return 1e5
  return math.sqrt(sum((u-v)**2 for u,v in zip(x,y)))
 def angle_dist():
  x,y=sa.get("rotation",[]),sb.get("rotation",[])
  if len(x)!=3 or len(y)!=3:return 1e5
  return max(abs((u-v+math.pi)%(2*math.pi)-math.pi) for u,v in zip(x,y))
 checks={"player_p":dist("p")<=.15,"camera_p":dist("camera")<=.20,"camera_rot":angle_dist()<=.06,"fov":abs(sa.get("fov",0)-sb.get("fov",0))<=.25,"far":abs(sa.get("far",0)-sb.get("far",0))<=.1,"scale":abs(sa.get("scale",0)-sb.get("scale",0))<1e-5,"lod":abs(sa.get("lod",0)-sb.get("lod",0))<1e-5}
 for k in ["andar","perspectiva","jato_view","vehicle","lancha","aeroporto"]:checks[k]=sa.get(k)==sb.get(k)
 pa,pb=a.get("pose"),b.get("pose")
 if pa or pb:
  checks["pose"]=bool(pa and pb and pa["clip"]==pb["clip"] and abs(pa["phase"]-pb["phase"])<.01)
 return all(checks.values()),checks
def images(rec, roi):
 paths=[pathlib.Path(x["file"]) for x in rec["shots"]];arr=[]
 for p in paths:
  im=Image.open(p).convert("RGB");w,h=im.size
  box=(int(w*roi[0]),int(h*roi[1]),int(w*roi[2]),int(h*roi[3]))
  x=np.asarray(im.crop(box),dtype=np.float32)/255.
  # sRGB -> linear luminance; median removes transient rain and temporal masks reject moving pixels.
  x=np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
  arr.append(x[...,0]*.2126+x[...,1]*.7152+x[...,2]*.0722)
 return np.stack(arr)
def energy(x, mask):
 med=np.median(x,axis=0);values=med[mask]
 if values.size<1000:return None
 lo,hi=np.percentile(values,[5,95])
 if hi-lo<.015:return None
 y=np.clip((med-lo)/(hi-lo),0,1)
 gx=(y[:-2,2:]+2*y[1:-1,2:]+y[2:,2:])-(y[:-2,:-2]+2*y[1:-1,:-2]+y[2:,:-2])
 gy=(y[2:,:-2]+2*y[2:,1:-1]+y[2:,2:])-(y[:-2,:-2]+2*y[:-2,1:-1]+y[:-2,2:])
 # Exclude gradient neighborhoods that touch temporal/rain mask.
 erode=np.ones_like(gx,dtype=bool)
 for dy in range(3):
  for dx in range(3):erode &= mask[dy:dy+gx.shape[0],dx:dx+gx.shape[1]]
 if np.count_nonzero(erode)<1000:return None
 return float(np.mean((gx*gx+gy*gy)[erode]))
def sharp(a,b,action):
 detail=[]
 for roi in rois(action,route,a["state"]):
  x=images(a,roi);y=images(b,roi)
  if x.shape!=y.shape:return None,[{"reason":"frame dimension mismatch"}]
  mask=(np.ptp(x,axis=0)<=.08)&(np.ptp(y,axis=0)<=.08)
  coverage=float(np.mean(mask));e0=energy(x,mask);e1=energy(y,mask)
  good=coverage>=.4 and e0 is not None and e1 is not None and e0>1e-6
  detail.append({"roi":roi,"stable_coverage":coverage,"base":e0,"candidate":e1,"ratio":e1/e0 if good else None})
 vals=[d["ratio"] for d in detail if d.get("ratio") is not None]
 return (float(np.mean(vals)) if vals else None),detail
def med(rec,key):
 l=[float(x[key]) for x in rec["samples"] if key in x];return float(np.median(l)) if l else 0.
def compress(rec):
 # Retain one actual rendered frame per ID as pixel-identical lossless WebP.
 shots=rec.get("shots",[])
 if not shots:return
 p=pathlib.Path(shots[0]["file"])
 if p.exists():
  im=Image.open(p).convert("RGB");dest=p.with_suffix(".webp")
  im.save(dest,format="WEBP",lossless=True,quality=90,method=4)
  assert np.array_equal(np.asarray(im),np.asarray(Image.open(dest).convert("RGB")))
  rec["evidence"]=str(dest)
 for shot in shots:
  f=pathlib.Path(shot["file"])
  if f.exists():f.unlink()
for profile,pid in profiles.items():
 A=load("base",profile);B=load("candidate",profile)
 for action in selected:
  id=f"R{route:02}-A{action:02}-{profile}"
  a=A.get(id,{"status":"NOT_TESTED","reason":"missing baseline"})
  b=B.get(id,{"status":"NOT_TESTED","reason":"missing candidate"})
  x={"id":id,"route":route,"action":action,"profile":pid,"base_status":a.get("status"),"candidate_status":b.get("status"),"measured_pair":False,"status":"NOT_TESTED","reason":[]}
  if a.get("status")=="PASS" and b.get("status")=="PASS" and (not readiness_ok(a,route,action) or not readiness_ok(b,route,action) or not metadata_ok(a,route,action) or not metadata_ok(b,route,action)):
   x["status"]="FAIL";x["reason"]=["transition/real GPU mask, aligned trace or action-call probe proof missing/incomplete"]
  elif a.get("status")!="PASS" or b.get("status")!="PASS":
   x["status"]="FAIL" if "FAIL" in [a.get("status"),b.get("status")] else "NOT_TESTED"
   x["reason"]=[a.get("reason"),b.get("reason")]
  else:
   x["measured_pair"]=True
   ma,mb=a["metrics"],b["metrics"]
   ratios={"fps":mb["fps"]/max(ma["fps"],.001),"p95":mb["p95_ms"]/max(ma["p95_ms"],.001),"video_median":med(b,"video")/max(med(a,"video"),1),"draw_median":med(b,"draws")/max(med(a,"draws"),1),"video_peak":mb["video_peak"]/max(ma["video_peak"],1)}
   x["metrics"]={"base":ma,"candidate":mb,"ratios":ratios,"video_delta_median":med(b,"video")-med(a,"video"),"draw_delta_median":med(b,"draws")-med(a,"draws")}
   x["camera_match"],x["camera_checks"]=camera_match(a,b)
   x["status"]="PASS"
   if not x["camera_match"]:
    x["status"]="HOLD";x["reason"].append("camera/pose not equivalent")
   else:
    try:x["sharpness_ratio"],x["roi_detail"]=sharp(a,b,action)
    except Exception as e:x["sharpness_ratio"]=None;x["reason"].append("ROI analysis: "+str(e))
    ratio=x.get("sharpness_ratio")
    if ratio is None:x["status"]="HOLD";x["reason"].append("ROI not comparable")
    elif ratio<.98:x["status"]="FAIL";x["reason"].append("normalized sharpness <98%")
   # Per-case regression flags. Software frame timings can be noisy; aggregate sustained issues.
   if ratios["video_median"]>1.02 or ratios["draw_median"]>1.02:
    x["status"]="FAIL";x["reason"].append("sustained median video/draw >2%")
   if ratios["p95"]>1.05 or ratios["fps"]<.95:
    if x["status"]=="PASS":x["status"]="HOLD"
    x["reason"].append("software timing >5% regression")
   x["hard_timing_flag"]=ratios["p95"]>1.10 or ratios["fps"]<.90
   if ma["max_ms"]<1000<=mb["max_ms"]:
    if x["status"]=="PASS":x["status"]="HOLD"
    x["reason"].append("new >=1s frame gap")
   x["software_gap"]=(ma["max_ms"]>=1000 or mb["max_ms"]>=1000)
  for rec in [a,b]:
   try:compress(rec)
   except Exception as e:x["status"]="FAIL";x["reason"].append("evidence preservation: "+str(e))
  x["evidence"]={"base":a.get("evidence"),"candidate":b.get("evidence")}
  records[id]={"base":a,"candidate":b};pairs.append(x)
# A route-level timing trend is meaningful only if more than one paired action shows it.
valid=[x for x in pairs if x["measured_pair"]]
hard=[x for x in valid if x.get("hard_timing_flag")]
route_timing={"p95_median":float(np.median([x["metrics"]["ratios"]["p95"] for x in valid])) if valid else None,"fps_median":float(np.median([x["metrics"]["ratios"]["fps"] for x in valid])) if valid else None,"hard_flags":len(hard)}
if len(valid)>=5 and len(hard)>=math.ceil(len(valid)*.5) and (route_timing["p95_median"]>1.10 or route_timing["fps_median"]<.90):
 for x in hard:x["status"]="FAIL";x["reason"].append("sustained route timing >10%")
summary={"route":route,"expected":len(selected)*2,"measured_pairs":len(valid),"counts":{k:sum(x["status"]==k for x in pairs) for k in ["PASS","FAIL","HOLD","NOT_TESTED"]},"route_timing":route_timing,"pairs":pairs}
(out/"summary.json").write_text(json.dumps(summary,indent=2))
(out/"records.json").write_text(json.dumps(records,indent=2))
for x in pairs: print("PAIR",x["id"],x["status"],"measured",x["measured_pair"],"sharpness",x.get("sharpness_ratio"),"reason",x["reason"])
print("ROUTE_SUMMARY",json.dumps({k:v for k,v in summary.items() if k!="pairs"}))
