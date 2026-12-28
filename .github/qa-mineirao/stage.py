import pathlib, hashlib, json, re, sys
root=pathlib.Path('.')
dist=root/"dist"
sha="d378f7b32b17260bcced41049689f3673dc3388db0c68ab02f06c6ca413f3156"
old_sha="73feb3c104c5b28703bfdba1cdea24c2e42349b99eb993cc7b6414de6b2beea2"
marker="e476f71ba2b7052b"
oldmarker="3e874ffdb2edad4a"
old="bh-"+old_sha[:16]+".pck"
new="bh-"+sha[:16]+".pck"
raw=pathlib.Path(sys.argv[1]).read_bytes()
digest=lambda data:hashlib.sha256(data).hexdigest()
assert len(raw)==143918700 and digest(raw)==sha
pin_path=root/".github/bh-v4/baseline.json"
pin=json.loads(pin_path.read_text())
assert pin["pack"]==old_sha and pin["bytes"]==143933148
for f,h in pin["files"].items():assert digest((dist/f).read_bytes())==h,f
parts=[]
for f,data in [(new,raw[:75497472]),(new+".part1",raw[75497472:])]:
 assert not (dist/f).exists()
 (dist/f).write_bytes(data)
 parts.append(dict(name=f,bytes=len(data),sha256=digest(data)))
manifest=dict(name=new,bytes=len(raw),sha256=sha,parts=parts)
manifest_text=json.dumps(manifest,separators=(",",":"))
(dist/(new+".parts.json")).write_text(manifest_text)
p=dist/"index.html";txt=p.read_text()
assert txt.count(oldmarker)==2 and txt.count(old)==2 and txt.count("143933148")==1
p.write_text(txt.replace(oldmarker,marker).replace(old,new).replace("143933148",str(len(raw))))
p=dist/"index.js";txt=p.read_text()
txt,n=re.subn(r'(?m)^    const BH_PACK_PARTS = .*?;$',"    const BH_PACK_PARTS = "+manifest_text+";",txt)
assert n==1
p.write_text(txt)
p=dist/"index.service.worker.js";txt=p.read_text()
assert txt.count(oldmarker)==2 and txt.count(old)==2
p.write_text(txt.replace(oldmarker,marker).replace(old,new))
p=root/".github/workflows/pages.yml";txt=p.read_text()
assert txt.count("bh-ac7c47c3fc000f86.pck")==1
p.write_text(txt.replace("bh-ac7c47c3fc000f86.pck",old))
pin["pages"]="ee42c233b316fdca6a7f7c3a0e31786b39e51b4f";pin["pack"]=sha;pin["bytes"]=len(raw)
for f in [old,old+".part1",old+".parts.json"]:del pin["files"][f]
for f in ["index.html","index.js","index.service.worker.js",new,new+".part1",new+".parts.json"]:pin["files"][f]=digest((dist/f).read_bytes())
pin_path.write_text(json.dumps(pin,indent=2)+"\n")
print("MINEIRAO_STAGE",sha,marker,manifest_text)
