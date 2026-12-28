
from repack_compiled import merge
import hashlib,json,pathlib,re
D=pathlib.Path('dist'); Q=pathlib.Path('.github/qa-fluidez')
BASE='08971c004d85314039a0fbabd6620f6f5acdb9394d40010aa2919167be5ac695'
CANDIDATE='0e7ead8a25dbcc44cb7ed53bd85ca06d2826dc50be7741adcd1d61cc1ec75b71'
OVERLAY='7c7e6d980fcd70938474fc21b3802f18f21c0bffecd2d78e67e7f2dbdc2e2521'
PREV='ca1fc68b8a0feca2e29c868dc66469dbc567e4a6'
old='bh-'+BASE[:16]+'.pck'; new='bh-'+CANDIDATE[:16]+'.pck'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
pin_path=pathlib.Path('.github/bh-v4/baseline.json')
pin=json.loads(pin_path.read_text())
assert pin['pack']==BASE and pin['bytes']==142833792
for name,digest in pin['files'].items():assert sha(D/name)==digest,name
assert sha(Q/'payload.pck')==OVERLAY
p=pathlib.Path('/tmp/bh-fluidez-base.pck')
p.write_bytes((D/old).read_bytes()+(D/(old+'.part1')).read_bytes())
assert sha(p)==BASE
out=pathlib.Path('/tmp/jato.pck')
size,digest=merge(p,Q/'payload.pck',out)
assert digest==CANDIDATE
raw=out.read_bytes()
parts=[]
for i,chunk in enumerate([raw[:75497472],raw[75497472:]]):
 name=new if i==0 else new+'.part1'
 (D/name).write_bytes(chunk)
 parts.append(dict(name=name,bytes=len(chunk),sha256=sha(D/name)))
spec=dict(name=new,bytes=size,sha256=digest,parts=parts)
(D/(new+'.parts.json')).write_text(json.dumps(spec,separators=(',',':')))
old_build='f3f2e8ee34ea3d5b'
new_build=hashlib.sha256((CANDIDATE+old_build+'jato2812').encode()).hexdigest()[:16]
html=(D/'index.html').read_text()
assert old in html and old_build in html
html=html.replace(old,new).replace('142833792',str(size)).replace(old_build,new_build)
(D/'index.html').write_text(html)
js=(D/'index.js').read_text()
assert old in js
js=re.sub(r'const BH_PACK_PARTS = (\{.*?\});','const BH_PACK_PARTS = '+json.dumps(spec,separators=(',',':'))+';',js,count=1)
assert new in js and old not in js
(D/'index.js').write_text(js)
sw=(D/'index.service.worker.js').read_text()
assert BASE[:16] in sw and old_build in sw
(D/'index.service.worker.js').write_text(sw.replace(BASE[:16],CANDIDATE[:16]).replace(old_build,new_build))
for key in list(pin['files']):
 if key.startswith(old):del pin['files'][key]
for name in ['index.html','index.js','index.service.worker.js',new,new+'.part1',new+'.parts.json']:pin['files'][name]=sha(D/name)
pin.update(pack=CANDIDATE,bytes=size,pages=PREV)
pin_path.write_text(json.dumps(pin,indent=2)+'\n')
test=pin_path.with_name('test_audit.py')
test.write_text(test.read_text().replace('142833792',str(size)))
assert old in pathlib.Path('.github/workflows/pages.yml').read_text()
print('BH_PCK_READY',size,digest)