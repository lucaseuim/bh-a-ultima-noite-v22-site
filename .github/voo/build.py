from packlib import read,pack
from pathlib import Path
import json,hashlib
dist=Path('../../dist')
path=Path('../bh-v4/baseline.json')
b=json.loads(path.read_text())
def digest(data):return hashlib.sha256(data).hexdigest()
for f,h in b['files'].items():assert digest((dist/f).read_bytes())==h,f
old='bh-a9b08bdcf761d0d8.pck'
data=(dist/old).read_bytes()+(dist/(old+'.part1')).read_bytes()
assert digest(data)==b['pack']
Path('official.pck').write_bytes(data)
h,e,v=read('official.pck')
_,d,w=read('delta.pck')
assert v==w==(4,4,7,2) and len(e)==1072
n=dict(e)
keys={x+'.gdc' for x in ['jato_rota','jato_painel','jato_modelo']}
for k in keys:n[k]=d[k]
assert {k for k in n if n[k]!=e[k]}==keys
size,sha=pack(h,n,'candidate.pck')
assert read('candidate.pck')[1]==n
name='bh-'+sha[:16]+'.pck'
data=Path('candidate.pck').read_bytes()
parts=[]
for fname,chunk in [(name,data[:75497472]),(name+'.part1',data[75497472:])]:
 (dist/fname).write_bytes(chunk)
 parts.append(dict(name=fname,bytes=len(chunk),sha256=digest(chunk)))
spec=json.dumps(dict(name=name,bytes=size,sha256=sha,parts=parts),separators=(',',':'))
(dist/(name+'.parts.json')).write_text(spec)
build=sha[:16]
radio=Path('radio-lj.js').read_bytes()
(dist/'radio-jatinho.js').write_bytes(radio)
for file in ['index.html','index.js','index.service.worker.js']:
 p=dist/file
 s=p.read_text()
 if file=='index.js':
  prev=(dist/(old+'.parts.json')).read_text().strip()
  assert prev in s
  s=s.replace(prev,spec)
 s=s.replace(old[:-4],name[:-4]).replace('144117564',str(size)).replace('a9b08bdcf761d0d8',build)
 s=s.replace("radio-jatinho.js?v=5f55c367a5cd92ec","radio-jatinho.js?v="+digest(radio)[:16])
 p.write_text(s)
assert spec in (dist/'index.js').read_text()
assert name in (dist/'index.html').read_text()
b.update(pack=sha,bytes=size)
b['files']={f.replace(old,name):digest((dist/f.replace(old,name)).read_bytes()) for f in b['files']}
path.write_text(json.dumps(b,indent=2)+'\n')
Path('files.txt').write_text(' '.join('dist/'+f for f in b['files'] if f.startswith(name)))
print(sha,size)
n['qa_reparo.gd']=(Path('reparo.gd').read_bytes(),0)
n['qa_rota.gd']=(Path('rota.gd').read_bytes(),0)
pack(h,n,'visual.pck')
Path('resumo.txt').write_text(path.read_text())
