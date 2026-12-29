import pathlib,hashlib,json,re,sys,zipfile
from packlib import read,pack
target=pathlib.Path(sys.argv[1]);qa=pathlib.Path(__file__).parent
dist=target/"dist";old="93bdc4768d8e012c";new="164a36dfdb75057a"
full="164a36dfdb75057a2e2aa4171b675c3f063fa6401d134cd51135c1c128aa1bc2"
basehash="93bdc4768d8e012c0018a864f5291d949d802cc4ad6306afda2f10a8834c1250"
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
base=pathlib.Path("base.pck")
base.write_bytes((dist/f"bh-{old}.pck").read_bytes()+(dist/f"bh-{old}.pck.part1").read_bytes())
assert sha(base)==basehash
h,d,v=read(base);original=dict(d)
assert hashlib.sha256(d["noite.gdc"][0]).hexdigest()=="a30f392a404e625d7b477932a6bedfaebbf0850bb0f0f08b34ec633060a3222c"
with zipfile.ZipFile(qa/"compiled_delta.zip") as z:d["noite.gdc"]=(z.read("noite.gdc"),0)
assert len(d)==1072 and set(d)==set(original) and [k for k in d if d[k]!=original[k]]==["noite.gdc"]
size,digest=pack(h,d,"candidate.pck")
assert size==144122780 and digest==full and read("candidate.pck")[1]==d
name=f"bh-{new}.pck"
raw=pathlib.Path("candidate.pck").read_bytes()
parts=[]
for i,data in enumerate((raw[:75497472],raw[75497472:])):
 n=name+(".part1" if i else "")
 p=dist/n;p.write_bytes(data)
 parts.append(dict(name=n,bytes=len(data),sha256=sha(p)))
assert parts[0]["sha256"]=="85900046038970fb14ae34a51f85e39b56a685dee83cce8b784cefabc0af6d24"
assert parts[1]["sha256"]=="1312ba635bb1ceb768e6861481598287b69b9f526d51f6a816c6f71ce8a086e2"
spec=dict(name=name,bytes=size,sha256=digest,parts=parts)
(dist/(name+".parts.json")).write_text(json.dumps(spec,separators=(",",":"))+"\n")
html=(qa/"qa_shell.html").read_text().replace(old,new).replace("144121548",str(size))
assert html.count(name)>=1 and "identidade-aba.js?v=05a24b671073930f" in html
(dist/"index.html").write_text(html)
js=(dist/"index.js").read_text()
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(spec,separators=(",",":"))+";",js)
assert n==1
(dist/"index.js").write_text(js)
worker=(dist/"index.service.worker.js").read_text().replace(old,new)
assert worker.count("identidade-aba.js?v=449196041aa1bc57")==1
worker=worker.replace("identidade-aba.js?v=449196041aa1bc57","identidade-aba.js?v=05a24b671073930f")
(dist/"index.service.worker.js").write_text(worker)
pin=target/".github/bh-v4/baseline.json"
prior=json.loads(pin.read_text());files=dict(prior["files"])
for suffix in ("",".part1",".parts.json"):
 del files[f"bh-{old}.pck{suffix}"]
 files[name+suffix]=""
for f in files:files[f]=sha(dist/f)
assert files["identidade-aba.js"]=="05a24b671073930fb1409d2f32b0625d8c2be8d78a3328175730b4bc8cc00f25"
assert files["radio-jatinho.js"]==prior["files"]["radio-jatinho.js"] and files["radio.js"]==prior["files"]["radio.js"]
pin.write_text(json.dumps(dict(pages="48f39d4a004df23b8982affbd3607d2d1be832c1",pack=full,bytes=size,files=files),indent=2)+"\n")
print("STAGE_VERIFIED",json.dumps(spec));print("PIN",json.dumps(json.loads(pin.read_text())))
