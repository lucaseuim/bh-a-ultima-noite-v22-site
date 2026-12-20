const {chromium}=require('playwright-core')
const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process')
;(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.log('Erro',e.message.slice(0,140)))
 p.on('console',m=>{if(/BH_INICIO|SCRIPT ERROR|WebGL context lost|Godot Engine/.test(m.text()))console.log(m.text().slice(0,150))})
 await p.goto('http://localhost:8080/')
 await p.evaluate(async()=>{
  const exigir=v=>{if(!v)throw Error('perfil')}
  const senha=crypto.randomUUID();sessionStorage.setItem('test-only',senha)
  const a=await abrir('Lucas',senha,true)
  await a.salvar(37)
  localStorage.removeItem('bh:perfil:lucas')
  exigir((await abrir('Lucas',senha,false)).xp===37)
  bhSalvarJogo('guest-save',false)
  window.bhPerfil='p:lucas'
  exigir(!bhLer())
  bhSalvarJogo('profile-save',false)
  exigir(bhLer()==='profile-save')
  bhFim()
  exigir(!bhLer())
  window.bhPerfil='guest'
  exigir(bhLer()==='guest-save')
  bhFim()
  document.querySelector('[name=nome]').value='Lucas'
  document.querySelector('[name=senha]').value=senha
 })
 console.log('IndexedDB XP e isolamento OK')
 await p.click('[name=acessar]')
 await p.waitForFunction(()=>!document.querySelector('#status'),null,{timeout:90000})
 assert(await p.evaluate(()=>window.bhXP===37 && localStorage.getItem('bh:modelo:p:lucas')==='625'))
 async function botao(re){
  for(let i=0;i<4;i++){
   await p.waitForTimeout(2500)
   await p.screenshot({path:'/tmp/bh.png'})
   const rows=execFileSync('tesseract',['/tmp/bh.png','stdout','--psm','11','tsv'],{encoding:'utf8'}).split('\n').map(l=>l.split('\t')).filter(a=>a[11])
   console.log(rows.map(a=>a[11]).join(' ').slice(0,260))
   const r=rows.find(a=>re.test(a[11]))
   if(r){await p.mouse.click(+r[6]+ +r[8]/2,+r[7]+ +r[9]/2);return}
  }
  throw Error('Botão não encontrado '+re)
 }
 await botao(/solo/i)
 await botao(/sobreviv/i)
 await p.waitForFunction(()=>window.bhLer()?.length>50,null,{timeout:90000})
 const primeiro=await p.evaluate(()=>bhLer())
 await p.waitForTimeout(12000)
 assert(await p.evaluate(s=>!!bhLer()&&s!==bhLer(),primeiro))
 require('node:fs').writeFileSync('/tmp/checkpoint.txt',primeiro)
 console.log('Partida solo com salvamentos sucessivos OK')
 const fs=require('node:fs')
 fs.writeFileSync('/tmp/project.godot','config_version=5')
 fs.writeFileSync('/tmp/verify.gd',"extends SceneTree\nfunc _initialize():\n var saved=Marshalls.base64_to_variant(FileAccess.get_file_as_string(\"/tmp/checkpoint.txt\"),false)\n var actor=saved.jogadores[saved.id]\n print(\"Visual e papel de sobrevivente \",actor.get(\"visual\",-1),\" \",not actor.k)\n if actor.k or actor.get(\"visual\",-1)!=625:\n  quit(1)\n  return\n quit()\n")
 execFileSync('curl',['-fsSL','--retry','2','https://github.com/godotengine/godot-builds/releases/download/4.7.2-stable/Godot_v4.7.2-stable_linux.x86_64.zip','-o','/tmp/engine.zip'])
 execFileSync('unzip',['-q','/tmp/engine.zip','-d','/tmp/engine'])
 const verify=()=>execFileSync('/tmp/engine/Godot_v4.7.2-stable_linux.x86_64',['--headless','--path','/tmp','-s','/tmp/verify.gd'],{stdio:'inherit',timeout:15000})
 verify()
 await p.reload()
 await p.evaluate(()=>{
  document.querySelector('[name=nome]').value='Lucas'
  document.querySelector('[name=senha]').value=sessionStorage.getItem('test-only')
  sessionStorage.removeItem('test-only')
 })
 await p.click('[name=acessar]')
 await p.waitForFunction(()=>!document.querySelector('#status'),null,{timeout:90000})
 const anterior=await p.evaluate(()=>bhLer())
 assert(anterior.length>50)
 await p.waitForFunction(s=>bhLer()&&bhLer()!==s,anterior,{timeout:90000})
 fs.writeFileSync('/tmp/checkpoint.txt',await p.evaluate(()=>bhLer()))
 verify()
 console.log('Retomada após recarga OK')
 await p.reload()
 await p.click('[name=visita]')
 await p.waitForFunction(()=>!document.querySelector('#status'),null,{timeout:90000})
 assert(await p.evaluate(()=>bhPerfil==='guest'&&!bhLer()&&bhXP===0))
 console.log('Convidado isolado OK')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
