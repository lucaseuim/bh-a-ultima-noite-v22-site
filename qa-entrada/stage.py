import pathlib,hashlib,json,re,sys,zipfile
from packlib import read,pack
target=pathlib.Path(sys.argv[1]);qa=pathlib.Path(__file__).parent
dist=target/"dist";old="93b7d2dcc1b2f7b8";new="2db514fdea547ccf"
full="2db514fdea547ccf66316aea803ea13e256824edfd39e316e5b65afebdfbc3d8"
basehash="93b7d2dcc1b2f7b896e18c7ba274cecfa46336254ab2bcbb53e8023b0af17f04"
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
pin=target/".github/bh-v4/baseline.json";prior=json.loads(pin.read_text())
assert prior["pack"]==basehash and prior["bytes"]==144158944
for f,digest in prior["files"].items():assert sha(dist/f)==digest,(f,"base pin")
base=pathlib.Path("base.pck")
base.write_bytes((dist/f"bh-{old}.pck").read_bytes()+(dist/f"bh-{old}.pck.part1").read_bytes())
assert sha(base)==basehash
h,d,v=read(base);original=dict(d)
import base64
patch=base64.b64decode((qa/"compiled.txt").read_bytes())
assert hashlib.sha256(patch).hexdigest()=="e03d48760fb00c59e83c8c27628fde1c07f4442a792e0bf4d8f845cd5254e9ed"
import io
with zipfile.ZipFile(io.BytesIO(patch)) as z:
 for k in z.namelist():d[k]=(z.read(k),0)
size,digest=pack(h,d,"candidate.pck")
assert size==144155712 and digest==full and read("candidate.pck")[1]==d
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
assert html.count(old)==4 and html.count("144158944")==1 and "perfil.js?v=login12&bh-profile=44796bf246b464ab" in html
html=html.replace(old,new).replace("144158944",str(size))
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
