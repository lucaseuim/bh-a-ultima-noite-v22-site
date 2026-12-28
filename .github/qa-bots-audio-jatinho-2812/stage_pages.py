# Assemble an isolated candidate; never publish or touch main.
import hashlib,json,pathlib,re,subprocess,sys,zipfile,tempfile
P=pathlib.Path
dist=P('dist')
OLD='c8e22a6068539c3d55fde5044046cd687ebcbd9488cdd8cfc85bea91a47ace8f'
NEW='1d496349b2e64d7f2802409c6fb85ad1a425e1d8cf1f35f58fa739dd4c4afef0'
PARENT='0a25daa218dcb612a1f26ff1e18673e4b61fd68c'
OLDMARK='db59f226872502d9'
MARK=hashlib.sha256((PARENT+NEW+'audio-bots-jatinho').encode()).hexdigest()[:16]
OLDNAME='bh-'+OLD[:16]+'.pck'
NEWNAME='bh-'+NEW[:16]+'.pck'
OLDN=143890152;NEWN=143888840
sha=lambda b:hashlib.sha256(b).hexdigest()
pin=P('.github/bh-v4/baseline.json')
baseline=json.loads(pin.read_bytes())
assert baseline['pack']==OLD and baseline['bytes']==OLDN, 'base diverged'
manifest=json.loads((dist/(OLDNAME+'.parts.json')).read_bytes())
assert manifest['sha256']==OLD and manifest['bytes']==OLDN
prefix=[(dist/p['name']).read_bytes() for p in manifest['parts']]
assert all(len(b)==p['bytes'] and sha(b)==p['sha256'] for p,b in zip(manifest['parts'],prefix))
with tempfile.TemporaryDirectory() as tmp:
 t=P(tmp)
 old=t/'original.pck';old.write_bytes(b''.join(prefix))
 del prefix
 payload=P('.github/qa-bots-audio-jatinho-2812/payload.zip')
 assert sha(payload.read_bytes())=='054c2bb18a0e2a30349033c1fb5e6238aaa3d5a79c7eb8633facedaae6cb0ab8'
 with zipfile.ZipFile(payload) as z:
  assert set(z.namelist())=={'repack.py','audio_base.pck','audio_candidate.pck','bots_base.pck','bots_candidate.pck','MANIFESTO.txt'}
  z.extractall(t)
 new=t/'candidate.pck'
 subprocess.run([sys.executable,str(t/'repack.py'),str(old),str(t/'audio_base.pck'),str(t/'audio_candidate.pck'),str(t/'bots_base.pck'),str(t/'bots_candidate.pck'),str(new)],check=True)
 b=new.read_bytes()
 assert len(b)==NEWN and sha(b)==NEW
 pieces=[b[:75497472],b[75497472:]]
 names=[NEWNAME,NEWNAME+'.part1']
 desc={'name':NEWNAME,'bytes':NEWN,'sha256':NEW,'parts':[]}
 for name,data in zip(names,pieces):
  (dist/name).write_bytes(data)
  desc['parts'].append({'name':name,'bytes':len(data),'sha256':sha(data)})
 jsdesc=json.dumps(desc,separators=(',',':'))
 (dist/(NEWNAME+'.parts.json')).write_text(jsdesc)
oldfiles=dict(baseline['files'])
for name in ['index.html','index.js','index.service.worker.js']:
 p=dist/name
 src=p.read_text()
 assert sha(p.read_bytes())==oldfiles[name], name
 if name=='index.js':
  pattern=r'const BH_PACK_PARTS = (.*?);'
  m=re.search(pattern,src)
  assert m and json.loads(m.group(1))==manifest
  src,n=re.subn(pattern,'const BH_PACK_PARTS = '+jsdesc+';',src)
  assert n==1
 else:
  assert OLDNAME in src and OLDMARK in src
  src=src.replace(OLDNAME,NEWNAME).replace(OLDMARK,MARK)
  # Worker cache version uses short pack in prefix (without .pck).
  src=src.replace('bh-'+OLD[:16], 'bh-'+NEW[:16])
  if name=='index.html':
   assert str(OLDN) in src
   src=src.replace(str(OLDN),str(NEWN))
 p.write_text(src)
 baseline['files'][name]=sha(p.read_bytes())
for n in [OLDNAME,OLDNAME+'.part1',OLDNAME+'.parts.json']:
 assert n in baseline['files'];baseline['files'].pop(n)
for n in [NEWNAME,NEWNAME+'.part1',NEWNAME+'.parts.json']:
 baseline['files'][n]=sha((dist/n).read_bytes())
baseline['pages']=PARENT;baseline['pack']=NEW;baseline['bytes']=NEWN
pin.write_text(json.dumps(baseline,indent=2)+'\n')
p=P('.github/bh-v4/test_audit.py');s=p.read_text();assert s.count(str(OLDN))==1;p.write_text(s.replace(str(OLDN),str(NEWN)))
p=P('.github/workflows/pages.yml');s=p.read_text()
assert s.count('packages = {active, "bh-0e7ead8a25dbcc44.pck"}')==1
p.write_text(s.replace('packages = {active, "bh-0e7ead8a25dbcc44.pck"}','packages = {active, "'+OLDNAME+'"}'))
print("AUDIO_BOTS_JATO_STAGE",MARK,NEW,NEWN,"rollback",OLDNAME)
assert sha((dist/OLDNAME).read_bytes())==oldfiles[OLDNAME]
assert sha((dist/(OLDNAME+'.part1')).read_bytes())==oldfiles[OLDNAME+'.part1']
# Only files explicitly updated above; no UI/auth/motor changes.
for n in oldfiles:
 if n not in ['index.html','index.js','index.service.worker.js',OLDNAME,OLDNAME+'.part1',OLDNAME+'.parts.json']:
  assert sha((dist/n).read_bytes())==oldfiles[n],n
