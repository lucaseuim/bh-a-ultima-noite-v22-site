import json,pathlib,sys
for v in ['base','candidate']:
 f=pathlib.Path('out')/v/'DAVI'/'result.json'
 j=json.loads(f.read_text());assert len(j['results'])==1
 r=j['results'][0]
 assert r['id']=='R01-A01-DAVI' and r['status']=='PASS',j
 assert all(s['ok'] for s in r['shots']) and r['metrics']['video_peak']>0 and r['metrics']['draw_p95']>0,r
 print('SMOKE_NOT_COUNTED',v,r['id'],r['metrics'])
print('VISUAL_SMOKE_READY')
