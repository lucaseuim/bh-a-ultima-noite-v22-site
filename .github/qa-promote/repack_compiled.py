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
def main():
 official,compiled,dst,*scripts=sys.argv[1:]
 assert len(scripts)==9 and set(scripts)=={'captura.gd','delegacia.gd','delegacia_visual.gd','gpu_recursos_mobile.gd','noite.gd','partida.gd','portaria.gd','resgate_hud.gd','teste_lucas.gd'}
 raw=pathlib.Path(official).read_bytes()
 assert len(raw)==142804000 and hashlib.sha256(raw).hexdigest()=='97cd1428939ea274fda5fb3756087408e04e549fad4eca43317f8b0c309e0487', 'wrong official base'
 del raw
 header,original,version=read(official);_,new,v2=read(compiled)
 assert version==v2,(version,v2)
 merged=dict(original);targets=set()
 for gd in scripts:
  gdc=gd+'c';remap=gd+'.remap'
  for name in (gdc,remap):
   assert name in original and name in new,name
   targets.add(name)
   merged[name]=new[name]
  assert gd not in merged and new[gdc][0][:4]==b'GDSC',gd
  assert ('path="res://'+gdc+'"').encode() in new[remap][0],remap
  assert new[gdc][0]!=original[gdc][0],gdc
 assert not any(n.endswith('.gd') for n in merged)
 size,digest=pack(header,merged,dst)
 _,verified,v3=read(dst)
 assert v3==version and set(verified)==set(original)
 changed={n for n in original if original[n]!=verified[n]}
 assert changed<=targets and {s+'c' for s in scripts}<=changed,(changed,targets)
 assert verified==merged
 print('PCK_COMPILED_QA',size,digest,'version',version,'files',len(verified),'changed',sorted(changed))
 print('No text .gd source; all original paths and untargeted payload hashes preserved; no tests or temp files imported.')
if __name__=='__main__':main()
