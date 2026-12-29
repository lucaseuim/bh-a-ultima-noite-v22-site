import pathlib,hashlib,json,re,sys,zipfile
from packlib import read,pack
target=pathlib.Path(sys.argv[1]);qa=pathlib.Path(__file__).parent
dist=target/"dist";old="b4e4e759e0cd2f34";new="484059b4b742a41d6"
full="484059b4b742a41d6f641e23beecc75917c8569e7c1b2444c7040ed0d445b9ed"
basehash="b4e4e759e0cd2f3490ef837cdf7c0a9e14a147c00f4c7dbb43e2110d352eb521"
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
pin=target/".github/bh-v4/baseline.json";prior=json.loads(pin.read_text())
assert prior["pack"]==basehash and prior["bytes"]==144330540
for f,digest in prior["files"].items():assert sha(dist/f)==digest,(f,"base pin")
base=pathlib.Path("base.pck")
base.write_bytes((dist/f"bh-{old}.pck").read_bytes()+(dist/f"bh-{old}.pck.part1").read_bytes())
assert sha(base)==basehash
h,d,v=read(base);original=dict(d)
assert hashlib.sha256(d["noite.gdc"][0]).hexdigest()=="5d9e9a177008a0d9c06b61557319a60cf6f54eba362c41ade401bbefcbf153c8"
with zipfile.ZipFile(qa/"fixture.zip") as z:d["noite.gdc"]=(z.read("noite.gdc"),0)
assert hashlib.sha256(d["noite.gdc"][0]).hexdigest()=="b53a727506fd328e4528520e62ce5dcf611a7efcb7d7173c6afa3e8c1abc8b6c"
assert set(d)==set(original) and [k for k in d if d[k]!=original[k]]==["noite.gdc"]
size,digest=pack(h,d,"candidate.pck")
assert size==144129004 and digest==full and read("candidate.pck")[1]==d
name=f"bh-{new}.pck"
raw=pathlib.Path("candidate.pck").read_bytes()
parts=[]
for i,data in enumerate((raw[:75497472],raw[75497472:])):
 n=name+(".part1" if i else "")
 p=dist/n;p.write_bytes(data)
 parts.append(dict(name=n,bytes=len(data),sha256=sha(p)))
assert parts[0]["sha256"]=="1ae4385acd0a102f0d879bba68e5f885bfd5b3f8c016752c26862d562264a960"
assert parts[1]["sha256"]=="11dba9d5a07785136da0002dc7a1967c4944bba90c755284be16d7b4943aab9f"
spec=dict(name=name,bytes=size,sha256=digest,parts=parts)
(dist/(name+".parts.json")).write_text(json.dumps(spec,separators=(",",":"))+"\n")
html=(dist/"index.html").read_text()
assert html.count(old)==4 and html.count("144330540")==1 and "perfil.js?v=login12&bh-profile=44796bf246b464ab" in html
html=html.replace(old,new).replace("144330540",str(size))
assert old not in html
(dist/"index.html").write_text(html)
js=(dist/"index.js").read_text()
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(spec,separators=(",",":"))+";",js)
assert n==1 and old not in js
(dist/"index.js").write_text(js)
worker=(dist/"index.service.worker.js").read_text()
assert worker.count(old)==5 and "perfil.js?v=login12&bh-profile=44796bf246b464ab" in worker
worker=worker.replace(old,new)
(dist/"index.service.worker.js").write_text(worker)
pages=target/".github/workflows/pages.yml"
p=pages.read_text()
assert p.count('"bh-da0cfa0f60f1b982.pck"')==1 and "needs: profile_regression" in p

files=dict(prior["files"])
for suffix in ("",".part1",".parts.json"):
 del files[f"bh-{old}.pck{suffix}"]
 files[name+suffix]=""
for f in files:files[f]=sha(dist/f)
for f in prior["files"]:
 if not f.startswith("bh-") and f not in ["index.html","index.js","index.service.worker.js"]:
  assert files[f]==prior["files"][f],f
assert files["perfil.js"]=="44796bf246b464abc4ef028289dc9b931dddb75bd77ad578dcbd0557af0a39d5"
pin.write_text(json.dumps(dict(pages="b8e14a4c3aeb27a328aac8c3ba08b63e69e9f621",pack=full,bytes=size,files=files),indent=2)+"\n")
print("STAGE_VERIFIED",json.dumps(spec));print("PIN",json.dumps(json.loads(pin.read_text())))
