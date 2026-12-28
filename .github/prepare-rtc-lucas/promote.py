"""Prepare an exact, auditable compiled release. Does not deploy/commit/push."""
import hashlib,json,pathlib,re,sys,tempfile
import repack
ROOT=pathlib.Path.cwd()
DIST=ROOT/"dist"
V4=ROOT/".github/bh-v4"
sys.path.insert(0,str(V4))
import audit
BASE="0437f706e355ebbaa1e8772acd815866eaa491a6"
SOURCE="4ddbf9df065ec93c68d089c769f091cafd325183"
OLD="dd10370e3c8e1f98a27acb801ea9b9591dddb9dd640df6461ce41319c23c618d"
NEW="4bf4b82b969ee7a298106ad59189c0264197520c80016ee60f02f563144e3470"
OLD_NAME=f"bh-{OLD[:16]}.pck"
NAME=f"bh-{NEW[:16]}.pck"
SIZE=142820640
BUILD=hashlib.sha256(("BH release pack "+NEW+" source "+SOURCE+" pages "+BASE).encode()).hexdigest()[:16]
NAMES="camera_jogo.gd noite.gd sala.gd".split()
sha=lambda b:hashlib.sha256(b).hexdigest()
compact=lambda v:json.dumps(v,separators=(",",":"),ensure_ascii=False)
def patch_once(text,old,new):
 assert text.count(old)==1,(old,text.count(old))
 return text.replace(old,new,1)
pin=json.loads((V4/"baseline.json").read_bytes())
assert pin["pack"]==OLD and audit.audit(DIST,pin)==142818432
oldspec=json.loads((DIST/(OLD_NAME+".parts.json")).read_bytes())
oldbytes=b"".join((DIST/p["name"]).read_bytes() for p in oldspec["parts"])
with tempfile.TemporaryDirectory() as tmp:
 base=pathlib.Path(tmp)/"official.pck";base.write_bytes(oldbytes)
 dst=pathlib.Path(tmp)/"compiled.pck"
 sys.argv=["repack",str(base),str(pathlib.Path(__file__).with_name("payload.pck")),str(dst),*NAMES]
 assert sha(pathlib.Path(sys.argv[2]).read_bytes())=='66683b72f3d06395ec51bb722dcdf184d34ecb45b5930e01820a43982a6050f0'
 repack.main()
 payload=dst.read_bytes()
assert len(payload)==SIZE and sha(payload)==NEW
parts=[]
for i,start in enumerate(range(0,len(payload),72*1024**2)):
 data=payload[start:start+72*1024**2];part=NAME+(".part"+str(i) if i else "")
 assert not (DIST/part).exists(),part
 (DIST/part).write_bytes(data)
 parts.append(dict(name=part,bytes=len(data),sha256=sha(data)))
assert len(parts)==2
spec=dict(name=NAME,bytes=SIZE,sha256=NEW,parts=parts)
(DIST/(NAME+".parts.json")).write_text(compact(spec))
html=(DIST/"index.html").read_text()
html=patch_once(html,'<meta name="bh-build" content="ee3c7de1bca9d060">',f'<meta name="bh-build" content="{BUILD}">')
html=patch_once(html,'"mainPack":"'+OLD_NAME+'"','"mainPack":"'+NAME+'"')
html=patch_once(html,'"'+OLD_NAME+'":142818432','"'+NAME+'":'+str(SIZE))
# Cache bust loader manifest without changing motor/runtime or profile identity.
loader="index.js?bh-runtime=51f09f2e3ceec575&bh-build=ee3c7de1bca9d060"
html=patch_once(html,loader,loader.split("&bh-build=")[0]+"&bh-build="+BUILD)
(DIST/"index.html").write_text(html)
js=(DIST/"index.js").read_text()
m=re.search(r'const BH_PACK_PARTS = (\{.*?\});',js)
assert m and json.loads(m[1])==oldspec
js=patch_once(js,m[0],"const BH_PACK_PARTS = "+compact(spec)+";")
(DIST/"index.js").write_text(js)
sw=(DIST/"index.service.worker.js").read_text()
sw=patch_once(sw,"bh-dd10370e3c8e1f98-qa-integrada-shellee3c7de1bca9d060","bh-"+NEW[:16]+"-qa-integrada-shell"+BUILD)
sw=patch_once(sw,loader,loader.split("&bh-build=")[0]+"&bh-build="+BUILD)
assert sw.count(OLD_NAME)==2
sw=sw.replace(OLD_NAME,NAME)
(DIST/"index.service.worker.js").write_text(sw)
# Preserve current official rollback files in deployment instead of old historical pack.
wf=ROOT/".github/workflows/pages.yml"
old_rollback='packages = {active, "bh-97cd1428939ea274.pck"}'
new_rollback='packages = {active, "'+OLD_NAME+'"}'
workflow_text=wf.read_text()
if new_rollback not in workflow_text:
 wf.write_text(patch_once(workflow_text,old_rollback,new_rollback))
else:
 assert workflow_text.count(new_rollback)==1 and old_rollback not in workflow_text
# Existing V4 audit pin regenerated. Old pin is still in prior commit; rollback preserves it.
for name in (OLD_NAME,OLD_NAME+".part1",OLD_NAME+".parts.json"):
 del pin["files"][name]
for name in [NAME,NAME+".part1",NAME+".parts.json","index.html","index.js","index.service.worker.js"]:
 pin["files"][name]=sha((DIST/name).read_bytes())
pin["pages"]=BASE;pin["pack"]=NEW;pin["bytes"]=SIZE
(V4/"baseline.json").write_text(json.dumps(pin,indent=2)+"\n")
test=V4/"test_audit.py"
test.write_text(patch_once(test.read_text(),"self.root,self.pin),142818432)","self.root,self.pin),"+str(SIZE)+")"))
assert audit.audit(DIST,pin)==SIZE
assert all(sha((DIST/p["name"]).read_bytes())==p["sha256"] for p in oldspec["parts"])
print("PROMOTE_PREPARE_PASS",BUILD,NEW,SIZE,compact(parts))
