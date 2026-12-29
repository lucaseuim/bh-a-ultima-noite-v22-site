import hashlib,struct,pathlib,zipfile,re,json,sys
target=pathlib.Path(sys.argv[1]);qa=pathlib.Path(__file__).parent;dist=target/'dist'
basecommit='549cd55c41d5fdb5be78d7b1e40e3a3817e012f8';old='da0cfa0f60f1b982';new='b4e4e759e0cd2f34'
oldhash='da0cfa0f60f1b982d4f5cadff2a87803d754d7de3113c8926e9e76874dbb52f2'
newhash='b4e4e759e0cd2f3490ef837cdf7c0a9e14a147c00f4c7dbb43e2110d352eb521'
def digest(b):return hashlib.sha256(b).hexdigest()
def sha(p):return digest(p.read_bytes())
def inspect(b):
 fb,di=struct.unpack_from('<QQ',b,24);count=struct.unpack_from('<I',b,di)[0]; p=di+4; entries={}
 assert b[:4]==b'GDPC' and count==1072
 for _ in range(count):
  k=struct.unpack_from('<I',b,p)[0];p+=4
  name=b[p:p+k].rstrip(b'\0').decode();p+=k
  ptr=p;o,s=struct.unpack_from('<QQ',b,p);p+=16
  md=b[p:p+16];p+=16;fl=struct.unpack_from('<I',b,p)[0];p+=4
  assert name not in entries and hashlib.md5(b[fb+o:fb+o+s]).digest()==md
  entries[name]=(o,s,ptr,fl,md)
 return fb,di,entries
pin=target/'.github/bh-v4/baseline.json'
prior=json.loads(pin.read_text())
assert prior['pack']==oldhash and prior['bytes']==144330460
for f,d in prior['files'].items():assert sha(dist/f)==d,(f,'base pin mismatch')
name='bh-'+old+'.pck';spec_old=json.loads((dist/(name+'.parts.json')).read_text())
assert spec_old['name']==name and spec_old['bytes']==144330460 and spec_old['sha256']==oldhash
base=(dist/name).read_bytes()+(dist/(name+'.part1')).read_bytes();assert len(base)==144330460 and digest(base)==oldhash
fb,di,entries=inspect(base);o,s,ptr,fl,md=entries['noite.gdc'];assert digest(base[fb+o:fb+o+s])=='de078220532c5ca757d9706fdcdfb13adda03cab31ad58d93175d389ed84edbc'
assert all(v[0]+v[1]<=o for k,v in entries.items() if k!='noite.gdc')
with zipfile.ZipFile(qa/'compiled_delta.zip') as z:
 assert set(z.namelist())=={'candidate.gdc','fixture.gdc'};gdc=z.read('candidate.gdc')
assert digest(gdc)=='5d9e9a177008a0d9c06b61557319a60cf6f54eba362c41ade401bbefcbf153c8'
directory=bytearray(base[di:]);struct.pack_into('<Q',directory,ptr-di+8,len(gdc));directory[ptr-di+16:ptr-di+32]=hashlib.md5(gdc).digest()
candidate=bytearray(base[:fb+o]);candidate.extend(gdc);candidate.extend(b'\0'*((-len(candidate))%16));struct.pack_into('<Q',candidate,32,len(candidate));candidate.extend(directory)
assert len(candidate)==144330540 and digest(candidate)==newhash
fb2,di2,entries2=inspect(candidate);assert entries.keys()==entries2.keys()
for k,(p0,s0,ptr0,f0,m0) in entries.items():
 p1,s1,ptr1,f1,m1=entries2[k]
 assert f0==f1
 if k!='noite.gdc': assert p0==p1 and s0==s1 and m0==m1 and base[fb+p0:fb+p0+s0]==candidate[fb2+p1:fb2+p1+s1],k
print('PACK_EXACT',len(candidate),newhash,'1071 entries byte-identical')
newname='bh-'+new+'.pck';parts=[]
for i,data in enumerate((candidate[:75497472],candidate[75497472:])):
 f=newname+('.part1' if i else '');p=dist/f;assert not p.exists();p.write_bytes(data);parts.append(dict(name=f,bytes=len(data),sha256=sha(p)))
assert parts[0]['sha256']=='7d0e716061dc80a43ae475acdee27ab4f4a5f45588dec598dc2996b9987a23e3'
assert parts[1]['sha256']=='c2e732b41041747d98fab9a526a6b16cb2602bf1bfcebf7e1a3ca615cfb8c702'
spec=dict(name=newname,bytes=len(candidate),sha256=newhash,parts=parts)
(dist/(newname+'.parts.json')).write_text(json.dumps(spec,separators=(',',':'))+'\n')
html=(dist/'index.html').read_text()
assert html.count(old)==4 and html.count('144330460')==1
html=html.replace(old,new).replace('144330460',str(len(candidate)))
config=json.loads(re.search(r'const GODOT_CONFIG = (.*?);',html)[1])
assert config['mainPack']==newname and config['fileSizes'][newname]==len(candidate)
assert '<meta name="bh-build" content="'+new+'">' in html and 'index.js?bh-runtime=51f09f2e3ceec575&bh-build='+new in html
(dist/'index.html').write_text(html)
js=(dist/'index.js').read_text()
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});','const BH_PACK_PARTS = '+json.dumps(spec,separators=(',',':'))+';',js)
assert n==1 and old not in js
(dist/'index.js').write_text(js)
worker=(dist/'index.service.worker.js').read_text();assert worker.count(old)==5
worker=worker.replace(old,new)
assert 'bh-'+new+'-shell'+new in worker and newname in worker and newname+'.part1' in worker
assert old not in worker
(dist/'index.service.worker.js').write_text(worker)
pages=target/'.github/workflows/pages.yml';w=pages.read_text()
assert w.count('bh-93bdc4768d8e012c.pck')==1
w=w.replace('bh-93bdc4768d8e012c.pck',name);pages.write_text(w)
# Preserve prior active rollback package bit for bit.
assert sha(dist/name)==prior['files'][name] and sha(dist/(name+'.part1'))==prior['files'][name+'.part1'] and sha(dist/(name+'.parts.json'))==prior['files'][name+'.parts.json']
assert 'packages = {active, "'+name+'"}' in w
files=dict(prior['files'])
for suffix in ('','.part1','.parts.json'):
 del files[name+suffix];files[newname+suffix]=''
for f in files:files[f]=sha(dist/f)
for f in ('perfil.js','radio.js','radio-jatinho.js','identidade-aba.js','motor.bin','index.manifest.json','index.audio.worklet.js','index.audio.position.worklet.js'):
 assert files[f]==prior['files'][f],f
pin.write_text(json.dumps(dict(pages=basecommit,pack=newhash,bytes=len(candidate),files=files),indent=2)+'\n')
print('STAGE_VERIFIED',json.dumps(spec));print('ROLLBACK_VERIFIED',name,oldhash);print('SHELL_PROFILE_CACHE_OK')
