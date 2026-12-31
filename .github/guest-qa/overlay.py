"""Private QA only. Repack exact approved compiled GDScript entries; never source overlays."""
import hashlib, pathlib, struct, sys
from collections import Counter
u32=lambda b,p:struct.unpack_from('<I',b,p)[0]
align=lambda x:(x+15)//16*16
def read(path):
 b=pathlib.Path(path).read_bytes()
 assert b[:4]==b'GDPC',path
 pack_ver,major,minor,patch,flags=struct.unpack_from('<5I',b,4)
 base,off=struct.unpack_from('<QQ',b,24)
 assert pack_ver==4 and flags==2 and 48<=base<=off<=len(b)-4,(pack_ver,flags,base,off)
 pos=off+4; out={}
 for _ in range(u32(b,off)):
  l=u32(b,pos);pos+=4
  assert l>0 and l%4==0
  name=b[pos:pos+l].rstrip(b'\0').decode();pos+=l
  ptr,size,md5,f=struct.unpack_from('<QQ16sI',b,pos);pos+=36
  assert name not in out and f==0 and base+ptr+size<=off,(name,f,ptr,size)
  dat=b[base+ptr:base+ptr+size]
  assert hashlib.md5(dat).digest()==md5, name
  out[name]=(dat,f)
 return b[:base],out,(pack_ver,major,minor,patch)
def pack(header,entries,dst):
 b=bytearray(header);base=len(b); records=[]
 for name,(data,flags) in sorted(entries.items()):
  p=align(len(b));b.extend(b'\0'*(p-len(b)));b.extend(data)
  n=name.encode();n+=b'\0'*((-len(n))%4)
  records.append(struct.pack('<I',len(n))+n+struct.pack('<QQ16sI',p-base,len(data),hashlib.md5(data).digest(),flags))
 off=align(len(b));b.extend(b'\0'*(off-len(b)));struct.pack_into('<Q',b,32,off)
 b.extend(struct.pack('<I',len(records)));b.extend(b''.join(records))
 pathlib.Path(dst).write_bytes(b)
 return len(b),hashlib.sha256(b).hexdigest()


if __name__=='__main__':
 import base64,json
 root=pathlib.Path('dist');old='2f6d730468721790';new='d418a1464a81eead';p=root/f'bh-{old}.pck'
 out=pathlib.Path('/tmp/base-original.pck');out.write_bytes(p.read_bytes()+(root/f'bh-{old}.pck.part1').read_bytes())
 header,entries,_=read(out); original=entries.copy()
 assert hashlib.sha256(entries['interface.gdc'][0]).hexdigest()=='7f07ed0f15ce580d9f83b914cfeb70a3e8b81467273860c3fe9364b04cd254ab'
 data=base64.b64decode(pathlib.Path('.github/guest-qa/interface-candidate.b64').read_text())
 entries['interface.gdc']=(data,0)
 out=pathlib.Path('/tmp/candidate.pck');n,sha=pack(header,entries,out)
 assert sha=='d418a1464a81eead783dcad06895071050ce92762a1b64740b9bf22887c650f4'
 _,final,_=read(out)
 assert [k for k in original if original[k]!=final[k]]==['interface.gdc']
 oldmanifest=json.loads((root/f'bh-{old}.pck.parts.json').read_text()); newmanifest={'name':f'bh-{new}.pck','bytes':n,'sha256':sha,'parts':[]}
 buf=out.read_bytes()
 for i,part in enumerate([buf[:75497472],buf[75497472:]]):
  name=f'bh-{new}.pck'+('.part1' if i else '')
  (root/name).write_bytes(part);newmanifest['parts'].append({'name':name,'bytes':len(part),'sha256':hashlib.sha256(part).hexdigest()})
 compact=lambda j:json.dumps(j,separators=(',',':'))
 (root/f'bh-{new}.pck.parts.json').write_text(compact(newmanifest))
 for fn in ['index.html','index.js','index.service.worker.js']:
  f=root/fn;s=f.read_text()
  if fn=='index.js':
   assert compact(oldmanifest) in s
   s=s.replace(compact(oldmanifest),compact(newmanifest))
  s=s.replace(old,new).replace(str(oldmanifest['bytes']),str(n));f.write_text(s)
 print('Isolated test overlay, one entry changed',sha)
