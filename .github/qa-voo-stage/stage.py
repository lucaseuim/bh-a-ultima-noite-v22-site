# QA staging only. Never touches main; parent and new SHA supplied explicitly.
import hashlib,json,pathlib,re,subprocess,sys,tempfile,zipfile
P=pathlib.Path
parent,new,newn=sys.argv[1:];newn=int(newn)
old="1d496349b2e64d7f2802409c6fb85ad1a425e1d8cf1f35f58fa739dd4c4afef0";oldn=143888840
dist=P("dist")
pin=P(".github/bh-v4/baseline.json")
baseline=json.loads(pin.read_bytes())
assert baseline["pack"]==old and baseline["bytes"]==oldn
sha=lambda x:hashlib.sha256(x).hexdigest()
oldfiles=dict(baseline["files"])
oldname="bh-"+old[:16]+".pck";newname="bh-"+new[:16]+".pck"
m=json.loads((dist/(oldname+".parts.json")).read_bytes())
assert m["sha256"]==old and m["bytes"]==oldn
for f,h in oldfiles.items():assert sha((dist/f).read_bytes())==h,f
with tempfile.TemporaryDirectory() as d:
 t=P(d)
 with (t/"official.pck").open("wb") as dest:
  for part in m["parts"]:
   data=(dist/part["name"]).read_bytes()
   assert len(data)==part["bytes"] and sha(data)==part["sha256"]
   dest.write(data)
 with zipfile.ZipFile(".github/qa-voo-stage/payload.zip") as z:
  assert set(z.namelist())=={"old.pck","new.pck","repack.py","packlib.py","MANIFESTO.txt"}
  z.extractall(t)
 subprocess.run([sys.executable,str(t/"repack.py")],cwd=t,check=True)
 b=(t/"candidate-voo.pck").read_bytes()
 assert len(b)==newn and sha(b)==new
 pieces=[b[:75497472],b[75497472:]]
 desc={"name":newname,"bytes":newn,"sha256":new,"parts":[]}
 for i,p in enumerate(pieces):
  name=newname if not i else newname+".part1"
  (dist/name).write_bytes(p)
  desc["parts"].append({"name":name,"bytes":len(p),"sha256":sha(p)})
 text=json.dumps(desc,separators=(",",":"))
 (dist/(newname+".parts.json")).write_text(text)
html=(dist/"index.html").read_text()
# Existing safe shell marker; only build markers change, not identity/radio/profile hashes.
matches=re.findall(r'content="([0-9a-f]{16})"',html)
assert "b7d52cd83d31e335" in matches
oldmark="b7d52cd83d31e335";mark=sha((parent+new+"voo-final").encode())[:16]
for f in ["index.html","index.js","index.service.worker.js"]:
 p=dist/f;s=p.read_text()
 if f=="index.js":
  pattern=r"const BH_PACK_PARTS = (.*?);"
  match=re.search(pattern,s);assert match and json.loads(match.group(1))==m
  s,count=re.subn(pattern,"const BH_PACK_PARTS = "+text+";",s);assert count==1
 else:
  assert oldname in s and oldmark in s
  s=s.replace(oldname,newname).replace(oldmark,mark).replace("bh-"+old[:16],"bh-"+new[:16])
  if f=="index.html":
   assert str(oldn) in s;s=s.replace(str(oldn),str(newn))
 p.write_text(s);baseline["files"][f]=sha(p.read_bytes())
for f in [oldname,oldname+".part1",oldname+".parts.json"]:
 baseline["files"].pop(f)
 assert sha((dist/f).read_bytes())==oldfiles[f]
for f in [newname,newname+".part1",newname+".parts.json"]:baseline["files"][f]=sha((dist/f).read_bytes())
baseline["pages"]=parent;baseline["pack"]=new;baseline["bytes"]=newn
pin.write_text(json.dumps(baseline,indent=2)+"\n")
for f,h in oldfiles.items():
 if f not in ["index.html","index.js","index.service.worker.js",oldname,oldname+".part1",oldname+".parts.json"]:
  assert sha((dist/f).read_bytes())==h,f
assert "packages = {active, \""+oldname+"\"}" in P(".github/workflows/pages.yml").read_text(),"rollback must be updated by connector before runner"
print("VOO_STAGE_OK",mark,new,newn,"rollback",oldname)
