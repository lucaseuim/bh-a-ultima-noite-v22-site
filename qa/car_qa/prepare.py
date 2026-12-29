import pathlib,hashlib,re,json,zipfile,sys
from packlib import read,pack
base=pathlib.Path("base.pck")
assert hashlib.sha256(base.read_bytes()).hexdigest()=="b4e4e759e0cd2f3490ef837cdf7c0a9e14a147c00f4c7dbb43e2110d352eb521"
h,d,v=read(base);orig=dict(d)
z=zipfile.ZipFile("qa/car_qa/fixture.zip")
for name in ["driver.gdc","driver.gd.remap"]:d[name]=(z.read(name),0)
target=d['Noite.tscn.remap'][0].decode().split('"')[1]
d["Noite.tscn.remap"]=(b'[remap]\npath="res://qa_car.tscn"\n',0)
d["qa_car.tscn"]=(('[gd_scene load_steps=3 format=3]\n[ext_resource type="PackedScene" path="'+target+'" id="1"]\n[ext_resource type="Script" path="res://driver.gd" id="2"]\n[node name="Noite" instance=ExtResource("1")]\n[node name="QA" type="Node" parent="."]\nscript = ExtResource("2")\n').encode(),0)
assert {k for k in orig if d[k]!=orig[k]}=={"Noite.tscn.remap"}
for variant in ("base","candidate"):
 p=pathlib.Path("site-"+variant);p.mkdir(exist_ok=True)
 import shutil
 for f in pathlib.Path("site").iterdir():
  if f.is_file():shutil.copyfile(f,p/f.name)
 v=dict(d)
 if variant=="candidate":
  v["noite.gdc"]=(z.read("noite.gdc"),0)
  assert hashlib.sha256(v["noite.gdc"][0]).hexdigest()=="372bc9eafc0063b500da77834eed8cb7d8447dcd3edb98861f4e7110e731a35c"
 assert {k for k in orig if v[k]!=orig[k]}==({"Noite.tscn.remap","noite.gdc"} if variant=="candidate" else {"Noite.tscn.remap"})
 size,digest=pack(h,v,p/"check.pck")
 assert read(p/"check.pck")[1]==v
 print("QA_FIXTURE_ONLY",variant,size,digest)
 html=(p/"index.html").read_text().replace("bh-b4e4e759e0cd2f34.pck","check.pck").replace("144330540",str(size)).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
 (p/"index.html").write_text(html)
 js=(p/"index.js").read_text()
 meta=dict(name="check.pck",bytes=size,sha256=digest,parts=[dict(name="check.pck",bytes=size,sha256=digest)])
 js=re.sub(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(meta)+";",js)
 (p/"index.js").write_text(js)
