"""Auditoria de distribuição somente leitura. Nunca autoriza promoção."""
import hashlib,json,os,pathlib,re,sys,urllib.request
ROOT="https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/"
def check(ok,code):
    if not ok: raise ValueError(code)
def audit(folder,pin,online=False,fetch=urllib.request.urlopen):
    total=hashlib.sha256()
    pack=pin["pack"]
    name="bh-"+pack[:16]+".pck"
    check(re.fullmatch("[0-9a-f]{64}",pack),"pin")
    parts=[name,name+".part1"]
    manifest=name+".parts.json"
    files=["index.html","index.js","index.service.worker.js","index.manifest.json","perfil.js","radio.js","motor.bin","index.audio.worklet.js","index.audio.position.worklet.js",manifest]+parts
    extras=["identidade-aba.js","radio-jatinho.js"]
    html_file=folder/"index.html"
    check(html_file.is_file() and not html_file.is_symlink(),"file")
    html=html_file.read_text()
    worker_file=folder/"index.service.worker.js"
    check(worker_file.is_file() and not worker_file.is_symlink(),"file")
    worker=worker_file.read_text()
    new_shell=any(x in html or x in worker or x in pin["files"] or (folder/x).exists() for x in extras)
    if new_shell: files+=extras
    check(set(files)==set(pin["files"]),"inventory")
    if new_shell:
        for x in extras:
            digest=pin["files"][x]
            check(re.fullmatch("[0-9a-f]{64}",digest),"pin")
            script=x+"?v="+digest[:16]
            check(html.count('<script src="'+script+'"></script>')==1 and worker.count('"'+script+'"')==1,"shell_ref")
            check(re.findall(r'<script[^>]+src=["\']('+re.escape(x)+r'[^"\']*)["\']',html)==[script],"shell_ref")
    size=0
    for f in files:
        p=folder/f
        check(p.is_file() and not p.is_symlink() and p.stat().st_size<100*1024**2,"file")
        h=hashlib.sha256()
        with p.open("rb") as src:
            while chunk:=src.read(1024**2):
                h.update(chunk)
                if f in parts: total.update(chunk);size+=len(chunk)
        check(h.hexdigest()==pin["files"][f],"sha256")
        if f in ["index.html","index.js","index.service.worker.js"]:
            check(name in p.read_text(),"shell")
        if f==manifest:
            m=json.loads(p.read_bytes())
            check(m["name"]==name and m["sha256"]==pack and m["bytes"]==pin["bytes"],"manifest")
            check(m["parts"]==[dict(name=x,bytes=(folder/x).stat().st_size,sha256=pin["files"][x]) for x in parts],"segments")
        if online:
            url=ROOT+f
            remote=hashlib.sha256()
            with fetch(url,timeout=30) as r:
                check(r.status==200 and r.url==url,"http")
                left=p.stat().st_size
                while chunk:=r.read(1024**2):
                    left-=len(chunk);check(left>=0,"overflow");remote.update(chunk)
                check(left==0 and remote.digest()==h.digest(),"cdn")
    check(total.hexdigest()==pack and size==pin["bytes"],"package")
    return size
def verify_profile_gate(pin):
    # Um release não pode desativar inadvertidamente a trava de autenticação
    # entre versões nem apontar o shell para um perfil.js diferente do testado.
    pages=pathlib.Path(".github/workflows/pages.yml").read_text()
    gate=pathlib.Path(".github/workflows/qa-login-regression.yml").read_text()
    tests=pathlib.Path(".github/bh-v4/profile-contract.cjs")
    check(re.search(r"(?m)^  profile_regression:\s*\n    uses: \./\.github/workflows/qa-login-regression\.yml\s*$",pages)!=None,"profile_gate")
    check(re.search(r"(?m)^  deploy:\s*\n    needs: profile_regression\s*$",pages)!=None,"profile_gate")
    check("workflow_call:" in gate and "browser: [chromium, webkit]" in gate and "node .github/bh-v4/profile-contract.cjs" in gate and "continue-on-error:" not in gate,"profile_gate")
    check(tests.is_file() and not tests.is_symlink() and "BH_PROFILE_REGRESSION_PASS" in tests.read_text(),"profile_gate")
    h=pathlib.Path("dist/index.html").read_text()
    w=pathlib.Path("dist/index.service.worker.js").read_text()
    scripts=re.findall(r'<script[^>]+src=["\'](perfil\.js[^"\']*)["\']',h)
    check(len(scripts)==1 and "bh-profile="+pin["files"]["perfil.js"][:16] in scripts[0] and w.count('"'+scripts[0]+'"')==1,"profile_shell")
    profile=pathlib.Path("dist/perfil.js").read_text()
    old_warning=re.compile(r"perfil\s+(?:encontrado|localizado)|segunda\s+verifica(?:ção|cao)|não\s+(?:abriu|foi possível abrir)\s+as\s+cópias\s+locais|digite\s+a\s+senha\s+original\s+manualmente",re.I)
    check(not any(old_warning.search(text) for text in (h,w,profile)),"profile_warning")
    check("LOGIN_FAILURE" in tests.read_text() and "oldWarning" in tests.read_text(),"profile_warning")
    print("BH_V4_PROFILE_WARNING_GUARD")
    print("BH_V4_PROFILE_GATE_REQUIRED")
def run():
    pin=json.loads(pathlib.Path(__file__).with_name("baseline.json").read_text())
    verify_profile_gate(pin)
    event=os.environ["GITHUB_EVENT_NAME"]
    check(event in ("push","pull_request","workflow_run","schedule","workflow_dispatch"),"event")
    online=event in ("workflow_run","schedule","workflow_dispatch")
    if event=="workflow_run":
        check(os.environ.get("DEPLOY_RESULT")=="success","deploy")
        check(os.environ.get("DEPLOY_SHA")==os.environ["GITHUB_SHA"],"stale")
    n=audit(pathlib.Path("dist"),pin,online)
    print("BH_V4_DISTRIBUTION_OK",event,n,"cdn" if online else "git","release=blocked")
if __name__=="__main__":
    try:run()
    except Exception as e:
        print("BH_V4_BLOCK",str(e) if type(e) is ValueError and re.fullmatch("[a-z0-9_]{1,20}",str(e)) else type(e).__name__)
        sys.exit(1)
