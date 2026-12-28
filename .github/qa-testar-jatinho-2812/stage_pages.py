# Assemble an isolated candidate; never publish or touch main.
import hashlib,json,pathlib,re,subprocess,sys,zipfile,tempfile
P=pathlib.Path
dist=P('dist')
OLD='0e7ead8a25dbcc44cb7ed53bd85ca06d2826dc50be7741adcd1d61cc1ec75b71'
NEW='c8e22a6068539c3d55fde5044046cd687ebcbd9488cdd8cfc85bea91a47ace8f'
PARENT='30fbf4fa576b0f4f98725b83e638dfe193de7568'
OLDMARK='330b2a0d1cbfe18a'
MARK=hashlib.sha256((PARENT+NEW+'teste-jatinho').encode()).hexdigest()[:16]
OLDNAME='bh-'+OLD[:16]+'.pck'
NEWNAME='bh-'+NEW[:16]+'.pck'
OLDN=143887576;NEWN=143890152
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
 with zipfile.ZipFile('.github/qa-testar-jatinho-2812/payload.zip') as z:
  assert set(z.namelist())=={'repack.py','base-compiled.pck','candidate-compiled.pck','MANIFESTO.txt'}
  z.extractall(t)
 new=t/'candidate.pck'
 subprocess.run([sys.executable,str(t/'repack.py'),str(old),str(t/'base-compiled.pck'),str(t/'candidate-compiled.pck'),str(new)],check=True)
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
assert s.count('packages = {active, "bh-08971c004d853140.pck"}')==1
p.write_text(s.replace('packages = {active, "bh-08971c004d853140.pck"}','packages = {active, "'+OLDNAME+'"}'))
print("TESTE_JATO_STAGE",MARK,NEW,NEWN,"rollback",OLDNAME)
assert sha((dist/OLDNAME).read_bytes())==oldfiles[OLDNAME]
assert sha((dist/(OLDNAME+'.part1')).read_bytes())==oldfiles[OLDNAME+'.part1']
# Only files explicitly updated above; no UI/auth/motor changes.
for n in oldfiles:
 if n not in ['index.html','index.js','index.service.worker.js',OLDNAME,OLDNAME+'.part1',OLDNAME+'.parts.json']:
  assert sha((dist/n).read_bytes())==oldfiles[n],n
