import pathlib,hashlib,re,json,zipfile,sys
from packlib import read,pack
base=pathlib.Path("base.pck")
assert hashlib.sha256(base.read_bytes()).hexdigest()=="93bdc4768d8e012c0018a864f5291d949d802cc4ad6306afda2f10a8834c1250"
h,d,v=read(base);original=dict(d)
z=zipfile.ZipFile("qa/diag-jato/compiled_delta.zip")
assert set(z.namelist())=={"noite.gdc","fixture_noite.gdc","driver.gdc","driver.gd.remap"}
d["noite.gdc"]=(z.read("noite.gdc"),0)
assert set(d)==set(original)
assert [k for k in d if d[k]!=original[k]]==["noite.gdc"]
size,digest=pack(h,d,"candidate-check.pck")
assert size==144122780 and digest=="164a36dfdb75057a2e2aa4171b675c3f063fa6401d134cd51135c1c128aa1bc2"
assert read("candidate-check.pck")[1]==d
print("CANDIDATE verified",size,digest)
d["noite.gdc"]=(z.read("fixture_noite.gdc"),0)
for name in ["driver.gdc","driver.gd.remap"]:d[name]=(z.read(name),0)
p=pathlib.Path("site")
size,digest=pack(h,d,p/"check.pck")
assert read(p/"check.pck")[1]==d
print("QA_DERIVATIVE",size,digest)
html=pathlib.Path("qa/diag-jato/qa_shell.html").read_text().replace("bh-93bdc4768d8e012c.pck","check.pck").replace("144121548",str(size)).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
(p/"index.html").write_text(html)
js=(p/"index.js").read_text()
meta=dict(name="check.pck",bytes=size,sha256=digest,parts=[dict(name="check.pck",bytes=size,sha256=digest)])
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});',"const BH_PACK_PARTS = "+json.dumps(meta)+";",js)
assert n==1
(p/"index.js").write_text(js)
