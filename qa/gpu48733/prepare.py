import pathlib,hashlib,re,json,zipfile,sys
from packlib import read,pack
mode=sys.argv[1]
base=pathlib.Path("base.pck")
assert hashlib.sha256(base.read_bytes()).hexdigest()=="93bdc4768d8e012c0018a864f5291d949d802cc4ad6306afda2f10a8834c1250"
h,d,v=read(base);original=dict(d)
z=zipfile.ZipFile("qa/gpu48733/web_delta.zip")
if mode=="candidate":
 for name in ["gpu_recursos_mobile.gdc","jato_painel.gdc"]:d[name]=(z.read(name),0)
 assert {k for k in d if d[k]!=original[k]}=={"gpu_recursos_mobile.gdc","jato_painel.gdc"}
 size,sha=pack(h,d,"check-candidate.pck")
 assert sha=="234f40af7e487528e043c8bb68e37667f0d437c2fef14e6f45e49ead93720843",(sha,size)
 assert read("check-candidate.pck")[1]==d
assert set(d)==set(original)
for name in ["driver.gdc","driver.gd.remap"]:d[name]=(z.read(name),0)
target=d['Noite.tscn.remap'][0].decode().split('"')[1]
d["Noite.tscn.remap"]=(b'[remap]\npath="res://qa_gpu48733.tscn"\n',0)
d["qa_gpu48733.tscn"]=(('[gd_scene load_steps=3 format=3]\n[ext_resource type="PackedScene" path="'+target+'" id="1"]\n[ext_resource type="Script" path="res://driver.gd" id="2"]\n[node name="Noite" instance=ExtResource("1")]\n[node name="QA" type="Node" parent="."]\nscript = ExtResource("2")\n').encode(),0)
p=pathlib.Path(sys.argv[2])
size,digest=pack(h,d,p/"check.pck")
assert read(p/"check.pck")[1]==d
print("QA_DERIVATIVE",mode,size,digest)
html=(p/"index.html").read_text().replace("bh-93bdc4768d8e012c.pck","check.pck").replace("144121548",str(size)).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
(p/"index.html").write_text(html)
js=(p/"index.js").read_text()
meta=dict(name="check.pck",bytes=size,sha256=digest,parts=[dict(name="check.pck",bytes=size,sha256=digest)])
js=re.sub(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(meta)+";",js)
(p/"index.js").write_text(js)
