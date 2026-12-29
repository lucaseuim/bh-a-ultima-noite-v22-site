import pathlib,hashlib,json,re,sys,zipfile,shutil
from packlib import read,pack
base=pathlib.Path("base.pck")
assert hashlib.sha256(base.read_bytes()).hexdigest()=="c206ea88c2ae98de98c675e5d51dda4eb9e0d50a5e1a8631c0074666c9a172d7"
h,d,v=read(base)
with zipfile.ZipFile("qa/visual_map/delta.zip") as z:
 meta=json.loads(z.read("delta.json"))
 assert meta["base_sha"]==hashlib.sha256(base.read_bytes()).hexdigest()
 orig=dict(d);candidate=dict(d)
 for key,sha in meta["changed"].items():
  assert not key.endswith(".gd") # no private GDScript source
  data=z.read(key);assert hashlib.sha256(data).hexdigest()==sha
  candidate[key]=(data,0)
 for key in meta["removed"]:del candidate[key]
 n,csha=pack(h,candidate,pathlib.Path("candidate.pck"))
 assert csha==meta["candidate_sha"]=="722f0a454023b7830f8ff8058aba76b9a876afe23bc427687f736a3c1d12cd76"
 assert n==144141564 and read("candidate.pck")[1]==candidate
 print("VISUAL_CANDIDATE_EXACT",n,csha,sorted(meta["changed"]))
with zipfile.ZipFile("qa/visual_map/fixture.zip") as z:
 for variant,entries in (("base",d),("candidate",candidate)):
  p=pathlib.Path("site-"+variant);p.mkdir(exist_ok=True)
  for f in pathlib.Path("site").iterdir():
   if f.is_file():shutil.copyfile(f,p/f.name)
  orig=dict(entries);entries=dict(entries)
  for name in ["driver.gdc","driver.gd.remap"]:entries[name]=(z.read(name),0)
  target=entries['Noite.tscn.remap'][0].decode().split('"')[1]
  entries["Noite.tscn.remap"]=(b'[remap]\npath="res://qa_visual.tscn"\n',0)
  entries["qa_visual.tscn"]=(('[gd_scene load_steps=3 format=3]\n[ext_resource type="PackedScene" path="'+target+'" id="1"]\n[ext_resource type="Script" path="res://driver.gd" id="2"]\n[node name="Noite" instance=ExtResource("1")]\n[node name="QA" type="Node" parent="."]\nscript = ExtResource("2")\n').encode(),0)
  assert {k for k in orig if entries[k]!=orig[k]}=={"Noite.tscn.remap"}
  size,digest=pack(h,entries,p/"check.pck")
  assert read(p/"check.pck")[1]==entries
  html=(p/"index.html").read_text().replace("bh-c206ea88c2ae98de.pck","check.pck").replace("144141472",str(size)).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
  (p/"index.html").write_text(html)
  js=(p/"index.js").read_text()
  spec=dict(name="check.pck",bytes=size,sha256=digest,parts=[dict(name="check.pck",bytes=size,sha256=digest)])
  js,count=re.subn(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(spec)+";",js)
  assert count==1
  (p/"index.js").write_text(js)
  print("VISUAL_QA_FIXTURE",variant,size,digest)
