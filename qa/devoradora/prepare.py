import hashlib,struct,pathlib,zipfile,re,json
def patch(base,new):
    fb,di=struct.unpack_from('<QQ',base,24)
    count=struct.unpack_from('<I',base,di)[0]; p=di+4; entries={}
    for _ in range(count):
        k=struct.unpack_from('<I',base,p)[0]; p+=4
        name=base[p:p+k].rstrip(b'\0').decode(); p+=k
        ptr=p; o,s=struct.unpack_from('<QQ',base,p); p+=16
        md=base[p:p+16]; p+=16; fl=struct.unpack_from('<I',base,p)[0];p+=4
        assert hashlib.md5(base[fb+o:fb+o+s]).digest()==md
        entries[name]=(o,s,ptr,fl)
    o,s,ptr,fl=entries['noite.gdc']
    assert all(v[0]+v[1]<=o for k,v in entries.items() if k!='noite.gdc')
    assert hashlib.sha256(base[fb+o:fb+o+s]).hexdigest()=='de078220532c5ca757d9706fdcdfb13adda03cab31ad58d93175d389ed84edbc'
    directory=bytearray(base[di:])
    struct.pack_into('<Q',directory,ptr-di+8,len(new)); directory[ptr-di+16:ptr-di+32]=hashlib.md5(new).digest()
    d=bytearray(base[:fb+o]); d.extend(new); d.extend(b'\0'*((-len(d))%16)); struct.pack_into('<Q',d,32,len(d));d.extend(directory)
    return d
p=pathlib.Path('site');base=pathlib.Path('base.pck').read_bytes()
assert hashlib.sha256(base).hexdigest()=='da0cfa0f60f1b982d4f5cadff2a87803d754d7de3113c8926e9e76874dbb52f2'
z=zipfile.ZipFile('qa/devoradora/compiled_delta.zip')
assert set(z.namelist())=={'candidate.gdc','fixture.gdc'}
candidate=patch(base,z.read('candidate.gdc'))
assert len(candidate)==144330540 and hashlib.sha256(candidate).hexdigest()=='b4e4e759e0cd2f3490ef837cdf7c0a9e14a147c00f4c7dbb43e2110d352eb521'
print('CANDIDATE_EXACT_OK',len(candidate))
fixture=patch(base,z.read('fixture.gdc')); sha=hashlib.sha256(fixture).hexdigest()
(p/'check.pck').write_bytes(fixture)
html=(p/'index.html').read_text().replace('bh-da0cfa0f60f1b982.pck','check.pck').replace('144330460',str(len(fixture))).replace('"serviceWorker":"index.service.worker.js"','"serviceWorker":""')
(p/'index.html').write_text(html)
js=(p/'index.js').read_text()
meta=dict(name='check.pck',bytes=len(fixture),sha256=sha,parts=[dict(name='check.pck',bytes=len(fixture),sha256=sha)])
js,n=re.subn(r'const BH_PACK_PARTS = (\{.*?\});','const BH_PACK_PARTS = '+json.dumps(meta)+';',js)
assert n==1
(p/'index.js').write_text(js)
print('FIXTURE',len(fixture),sha)
