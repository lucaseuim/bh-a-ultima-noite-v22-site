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
  const senha=crypto.randomUUID()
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
 console.log('Partida solo com salvamentos sucessivos OK')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
