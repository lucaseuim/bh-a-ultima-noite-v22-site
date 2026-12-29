import pathlib,hashlib,re,json,zipfile,sys
from packlib import read,pack
base=pathlib.Path("base.pck")
assert hashlib.sha256(base.read_bytes()).hexdigest()=="da0cfa0f60f1b982d4f5cadff2a87803d754d7de3113c8926e9e76874dbb52f2"
h,d,v=read(base);orig=dict(d)
z=zipfile.ZipFile("qa/car_qa/fixture.zip")
for name in ["driver.gdc","driver.gd.remap"]:d[name]=(z.read(name),0)
target=d['Noite.tscn.remap'][0].decode().split('"')[1]
d["Noite.tscn.remap"]=(b'[remap]\npath="res://qa_car.tscn"\n',0)
d["qa_car.tscn"]=(('[gd_scene load_steps=3 format=3]\n[ext_resource type="PackedScene" path="'+target+'" id="1"]\n[ext_resource type="Script" path="res://driver.gd" id="2"]\n[node name="Noite" instance=ExtResource("1")]\n[node name="QA" type="Node" parent="."]\nscript = ExtResource("2")\n').encode(),0)
assert {k for k in orig if d[k]!=orig[k]}=={"Noite.tscn.remap"}
p=pathlib.Path("site")
size,digest=pack(h,d,p/"check.pck")
assert read(p/"check.pck")[1]==d
print("QA_FIXTURE_ONLY",size,digest)
html=(p/"index.html").read_text().replace("bh-da0cfa0f60f1b982.pck","check.pck").replace("144330460",str(size)).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
(p/"index.html").write_text(html)
js=(p/"index.js").read_text()
meta=dict(name="check.pck",bytes=size,sha256=digest,parts=[dict(name="check.pck",bytes=size,sha256=digest)])
js=re.sub(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(meta)+";",js)
(p/"index.js").write_text(js)
