
from repack_compiled import read,pack
import hashlib,json,pathlib,re
D=pathlib.Path('dist'); Q=pathlib.Path('.github/qa-fluidez')
BASE='b1569716d34c97822a432c34f8d1b72b2e37d41f88a2d72020f84ac29f216634'
CANDIDATE='43982f248599d04446942cfa08cc47bbc180fbdcbfbd016d169b034d0170a276'
OVERLAY='686c31688e51fed181c5a3fa297924b737b6bac45d9c38a0552cacad1c2bb9e1'
PREV='9c110293fbd653567791a5b3f6bdbe3b39233cb4'
old='bh-'+BASE[:16]+'.pck'; new='bh-'+CANDIDATE[:16]+'.pck'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
pin_path=pathlib.Path('.github/bh-v4/baseline.json')
pin=json.loads(pin_path.read_text())
assert pin['pack']==BASE and pin['bytes']==142830304
for name,digest in pin['files'].items():assert sha(D/name)==digest,name
assert sha(Q/'payload.pck')==OVERLAY
p=pathlib.Path('/tmp/bh-fluidez-base.pck')
p.write_bytes((D/old).read_bytes()+(D/(old+'.part1')).read_bytes())
assert sha(p)==BASE
h,old_entries,version=read(p)
_,overlay,v2=read(Q/'payload.pck')
assert version==v2
target={name+'.gdc' for name in ('delegacia_visual','mineirao_visual')}
merged=dict(old_entries)
for name in target:
 assert overlay[name][0][:4]==b'GDSC'
 assert overlay[name]!=old_entries[name]
 merged[name]=overlay[name]
out=pathlib.Path('/tmp/bh-fluidez-candidate.pck')
size,digest=pack(h,merged,out)
assert digest==CANDIDATE
_,verified,v3=read(out)
assert v3==version and set(verified)==set(old_entries)
assert {n for n in verified if verified[n]!=old_entries[n]}==target
assert len(verified)==1046
assert not any(n.endswith('.gd') for n in verified)
raw=out.read_bytes()
parts=[]
for i,chunk in enumerate([raw[:75497472],raw[75497472:]]):
 name=new if i==0 else new+'.part1'
 (D/name).write_bytes(chunk)
 parts.append(dict(name=name,bytes=len(chunk),sha256=sha(D/name)))
spec=dict(name=new,bytes=size,sha256=digest,parts=parts)
(D/(new+'.parts.json')).write_text(json.dumps(spec,separators=(',',':')))
old_build='049d2ca182202bc8'
new_build=hashlib.sha256((CANDIDATE+old_build+'webgl1228').encode()).hexdigest()[:16]
html=(D/'index.html').read_text()
assert old in html and old_build in html
html=html.replace(old,new).replace('142830304',str(size)).replace(old_build,new_build)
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
test.write_text(test.read_text().replace('142830304',str(size)))
assert old in pathlib.Path('.github/workflows/pages.yml').read_text()
print('BH_PCK_READY',size,digest,len(verified),sorted(target))
