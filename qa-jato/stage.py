import pathlib,hashlib,json,re,sys,zipfile
from packlib import read,pack
target=pathlib.Path(sys.argv[1]);qa=pathlib.Path(__file__).parent
dist=target/"dist";old="2db514fdea547ccf";new="2f6d730468721790"
full="2f6d730468721790a4dc825b7ed8eb52cb67570de7a3c8cb6c4995cbfed3c343"
basehash="2db514fdea547ccf66316aea803ea13e256824edfd39e316e5b65afebdfbc3d8"
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
pin=target/".github/bh-v4/baseline.json";prior=json.loads(pin.read_text())
assert prior["pack"]==basehash and prior["bytes"]==144155712
for f,digest in prior["files"].items():assert sha(dist/f)==digest,(f,"base pin")
base=pathlib.Path("base.pck")
base.write_bytes((dist/f"bh-{old}.pck").read_bytes()+(dist/f"bh-{old}.pck.part1").read_bytes())
assert sha(base)==basehash
h,d,v=read(base);original=dict(d)
import base64
patch=base64.b64decode((qa/"compiled.txt").read_bytes())
assert hashlib.sha256(patch).hexdigest()=="7d2ce540dd30fd6a9345c9074e3041c41bacfdf15797b97b2cc998c083dddb25"
import io
with zipfile.ZipFile(io.BytesIO(patch)) as z:
 for k in z.namelist():d[k]=(z.read(k),0)
size,digest=pack(h,d,"candidate.pck")
assert size==144157168 and digest==full and read("candidate.pck")[1]==d
name=f"bh-{new}.pck"
raw=pathlib.Path("candidate.pck").read_bytes()
parts=[]
for i,data in enumerate((raw[:75497472],raw[75497472:])):
 n=name+(".part1" if i else "")
 p=dist/n;p.write_bytes(data)
 parts.append(dict(name=n,bytes=len(data),sha256=sha(p)))


spec=dict(name=name,bytes=size,sha256=digest,parts=parts)
(dist/(name+".parts.json")).write_text(json.dumps(spec,separators=(",",":"))+"\n")
html=(dist/"index.html").read_text()
assert html.count(old)==4 and html.count("144155712")==1 and "perfil.js?v=login12&bh-profile=44796bf246b464ab" in html
html=html.replace(old,new).replace("144155712",str(size))
assert old not in html
(dist/"index.html").write_text(html)
js=(dist/"index.js").read_text()
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(spec,separators=(",",":"))+";",js)
assert n==1
recent=json.loads(re.search(r"const recentPacks=(\[.*?\]);",js)[1])
recent=[json.loads((dist/f"bh-{old}.pck.parts.json").read_bytes()),recent[0]]
js=re.sub(r"const recentPacks=\[.*?\];","const recentPacks="+json.dumps(recent,separators=(",",":"))+";",js)

(dist/"index.js").write_text(js)
worker=(dist/"index.service.worker.js").read_text()
assert worker.count(old)==5 and "perfil.js?v=login12&bh-profile=44796bf246b464ab" in worker
worker=worker.replace(old,new)
(dist/"index.service.worker.js").write_text(worker)
pages=target/".github/workflows/pages.yml"
p=pages.read_text()
assert p.count('"bh-b4e4e759e0cd2f34.pck"')==1 and "needs: profile_regression" in p

files=dict(prior["files"])
for suffix in ("",".part1",".parts.json"):
 del files[f"bh-{old}.pck{suffix}"]
 files[name+suffix]=""
for f in files:files[f]=sha(dist/f)
for f in prior["files"]:
 if not f.startswith("bh-") and f not in ["index.html","index.js","index.service.worker.js"]:
  assert files[f]==prior["files"][f],f
assert files["perfil.js"]=="44796bf246b464abc4ef028289dc9b931dddb75bd77ad578dcbd0557af0a39d5"
pin.write_text(json.dumps(dict(pages=sha(pages),pack=full,bytes=size,files=files),indent=2)+"\n")
print("STAGE_VERIFIED",json.dumps(spec));print("PIN",json.dumps(json.loads(pin.read_text())))
