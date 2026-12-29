extends SceneTree
const V=preload("res://jato_voo.gd")
const R=preload("res://jato_rota.gd")
func _initialize():
 for fps in [4,6,9,20,30,60]:
  var dt=1./fps
  for ordem in [0,1]:
   var s=R.novo()
   s.piloto=1;s.porta=true;s.cabine=true
   V.comandos(s,38 if ordem==0 else 30)
   V.comandos(s,30 if ordem==0 else 38)
   V.comandos(s,28)
   for i in fps*2:
    V.rolagem(s,dt)
    if s.fase==2:break
   assert(s.fase==2)
   s.altura=45.;s.voo.vertical=-13.
   V.comandos(s,30)
   var tempo=0.
   while tempo<.6 and s.voo.vertical<=0.:
    V.passo(s,dt);tempo+=dt
   assert(s.voo.vertical>0. and tempo<=.51)
   V.comandos(s,28)
   for i in fps:V.passo(s,dt)
   assert(is_zero_approx(s.voo.vertical))
   if ordem==0:print("PASS ",fps," FPS, inversão ",tempo)
  var freio=R.novo()
  freio.piloto=1;freio.porta=true;freio.cabine=true
  V.comandos(freio,38);V.comandos(freio,30);V.comandos(freio,36)
  V.rolagem(freio,dt)
  assert(freio.fase==0 and not freio.voo.decolar_solicitado)
 quit()
