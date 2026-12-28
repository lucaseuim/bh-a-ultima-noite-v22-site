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

def merge(path,overlay,dst,check=False):
 h,orig,v=read(path)
 _,extra,v2=read(overlay)
 assert v==v2
 if check:
  _,base,_=read("baseline.pck")
  for n in ["noite.gdc","partida.gdc"]:
   assert orig[n]==base[n],n+" divergiu"
 merged=dict(orig)
 for n,val in extra.items():
  if n in ("noite.gdc","partida.gdc") or n.startswith(("jato_","jatinho/",".godot/imported/")):
   assert not n.endswith(".gd")
   if n in orig and n not in ("noite.gdc","partida.gdc"):assert orig[n]==val,n
   merged[n]=val
 for n in ["noite","partida","jato_rota","jato_painel","jato_modelo"]:
  assert merged[n+".gdc"][0][:4]==b"GDSC" and n+".gd.remap" in merged
 assert "jatinho/jatinho.glb.import" in merged
 assert any(n.endswith(".scn") and "jatinho.glb" in n for n in merged)
 size,digest=pack(h,merged,dst)
 assert read(dst)[1]==merged
 print("JATO_PCK",size,digest,len(merged))
 return size,digest
