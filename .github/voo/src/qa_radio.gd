extends SceneTree
const R=preload("res://jato_rota.gd")
const P=preload("res://jato_painel.gd")
func _initialize():call_deferred("run")
func run():
 var s=R.novo()
 var u={"p":R.V.BOCA,"hp":100,"k":false}
 var j={"mapa":0,"unido":true,"visita":false,"preparo":0,"fim":"","tempo":620.,"jogadores":{1:u},"missoes":{"estado":{"jato":s}}}
 R.agir(j,u,R.INICIO+R.RADIO+16)
 assert(s.radio_lj==16)
 s.bancos[1]=0;s.bancos[2]=1;s.piloto=1
 s.fase=2;s.altura=90.;R.V.preparar(s)
 var a=P.dados_radio(s,u,1,615.)
 var b=P.dados_radio(s,u,2,615.)
 assert(a.aBordo and b.aBordo and a.inicioEpoch==b.inicioEpoch and a.posicao==5. and b.posicao==5.)
 var outro={"k":true,"p":R.V.BOCA+Vector2(120,0),"hp":100}
 var g=P.dados_radio(s,outro,3,615.)
 assert(not g.controle and not g.aBordo and is_equal_approx(g.distancia,150.))
 j.jogadores[3]=outro
 R.agir(j,outro,R.INICIO+R.RADIO)
 assert(s.radio_lj==16)
 var h=P.new();root.add_child(h)
 h.iniciar({"j":j,"local_id":1})
 for dim in [Vector2i(896,414),Vector2i(844,390),Vector2i(667,375),Vector2i(568,320)]:
  root.size=dim
  await process_frame
  h.radio_ms=-1000;h.atualizar_radio()
  h.voo_hud.atualizar(s,true)
  var ret=h.botao_radio.get_global_rect()
  assert(h.botao_radio.visible and ret.size.y>=46)
  assert(not ret.intersects(h.voo_hud.trilho))
  assert(ret.end.y<h.voo_hud.centro.y-h.voo_hud.raio)
  print("RADIO ",dim," ",ret)
 R.agir(j,u,R.INICIO+R.RADIO)
 assert(s.radio_lj==0)
 h.free();print("RADIO_OK");quit()
