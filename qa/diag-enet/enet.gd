extends SceneTree
var fail=0
var scenes=[]
func _initialize():call_deferred("run")
func check(ok,msg):
 if not ok:fail+=1;push_error("JATO_ENET_FAIL "+msg)
 else:print("JATO_ENET_PASS "+msg)
 return ok
func cena(nome):
 var holder=Node.new()
 holder.name=nome
 root.add_child(holder)
 set_multiplayer(SceneMultiplayer.new(),holder.get_path())
 var n=load("res://Noite.tscn").instantiate()
 n.name="Noite";n.adiar_mapa=true;n.adiar_montagem=true
 holder.add_child(n)
 scenes.append(n)
 return n
func wait_ok(fn,secs):
 var deadline=Time.get_ticks_msec()+int(secs*1000)
 while Time.get_ticks_msec()<deadline:
  if fn.call():return true
  await process_frame
 return false
func set_mobile(n):
 n.visao.mobile_web=true;n.visao.economico=true;n.visao.pressao_gpu=true;n.visao.espelho_web=false
 n.gpu_residencia.ativado=true
func run():
 var args=OS.get_cmdline_user_args()
 var total=int(args[0])
 create_timer(160.).timeout.connect(func():push_error("JATO_ENET Timeout");quit(9))
 var h=cena("Host")
 var guests=[]
 for i in range(1,total):guests.append(cena("Guest%d"%i))
 await process_frame
 h.pagina(2);h.sala.visual=652
 h.apelido_entrada.text="QAHost";h.nome_sala_entrada.text="QA local"
 h.hospedar()
 for i in guests.size():
  var g=guests[i]
  g.pagina(2);g.sala.visual=652;g.apelido_entrada.text="QAGuest%d"%i;g.ip.text="127.0.0.1";g.entrar()
 if not check(await wait_ok(func():return h.sala.perfis.size()==total,12.),"perfis "+str(total)):quit(1);return
 h.comecar()
 if not check(await wait_ok(func():return h.ativo and guests.all(func(g):return g.ativo),55.),"partida ENet iniciou "+str(total)):quit(1);return
 check(h.multiplayer.get_peers().size()==total-1 and not h.sinalizacao.ativo,"transporte local sem sinalizacao")
 var g=h
 for visitante in guests:
  if not h.j.jogadores[visitante.local_id].k:
   g=visitante
   break
 set_mobile(g)
 var id=g.local_id
 var observador=guests[0] if g==h else g
 var u=h.j.jogadores[id]
 check(not u.k,"ator de QA é sobrevivente da partida")
 print("JATO_ENET_ACTOR ", "host" if g==h else "remoto")

 var R=load("res://jato_rota.gd")
 var V=load("res://jato_voo.gd")
 var T=load("res://teste_lucas.gd")
 h.j.preparo=0.
 var antes=h.j.tempo
 var estado=R.novo()
 var motor=R.ponto_reparo(estado)
 u.p=motor+Vector2(8,0);u.margem_segura=u.p;u.andar_cine=0;u.vel=0.
 check(not T.ir(h.j,u,"jatinho") and not h.j.missoes.estado.has("jato_demo"),"atalho teste negado ao convidado normal")
 if g==h:h.acao(R.INICIO+2)
 else:g.usar.rpc_id(1,R.INICIO+2)
 await create_timer(.6).timeout
 check(not h.j.missoes.estado.has("jato"),"reparo remoto distante negado")
 for etapa in range(3):
  var alvo=R.ponto_reparo(estado)
  u.p=alvo;u.margem_segura=alvo
  if not check(await wait_ok(func():return observador.j.jogadores[id].p.distance_to(alvo)<1.,12.),"componente real sincronizado "+str(etapa)):quit(1);return
  if g==h:h.acao(R.INICIO+2)
  else:g.usar.rpc_id(1,R.INICIO+2)
  if not check(await wait_ok(func():return h.j.missoes.estado.get("jato",{}).get("etapa",-1)==etapa+1 and observador.j.missoes.estado.get("jato",{}).get("etapa",-1)==etapa+1,15.),"reparo por RPC "+str(etapa)):quit(1);return
  estado=h.j.missoes.estado.jato
  check(not u.has("aeroporto"),"reparo sem retirar ator do mapa "+str(etapa))
 var porta=V.saida_cabine(estado)
 u.p=porta;u.margem_segura=porta
 if not check(await wait_ok(func():return observador.j.jogadores[id].p.distance_to(porta)<1.,12.),"escada sincronizada"):quit(1);return
 for op in [3,4,6,7]:
  if g==h:h.acao(R.INICIO+op)
  else:g.usar.rpc_id(1,R.INICIO+op)
  await create_timer(.3).timeout
 if not check(await wait_ok(func():return estado.piloto==id and estado.porta and estado.cabine and observador.j.missoes.estado.jato.piloto==id,10.),"embarque/piloto/trancas por RPC"):quit(1);return
 check(h.j.jogadores[id].p.x>=3000 and h.j.jogadores[id].aeroporto.distance_to(porta)<2.2,"origem física embarcado")
 var intruso=h if g!=h else guests[0]
 if intruso==h:h.acao(R.INICIO+V.POT_ABS+4)
 else:intruso.usar.rpc_id(1,R.INICIO+V.POT_ABS+4)
 await create_timer(.4).timeout
 check(estado.potencia==0,"comando intruso rejeitado pelo host")
 if g==h:h.acao(R.INICIO+12)
 else:g.usar.rpc_id(1,R.INICIO+12)
 if not check(await wait_ok(func():return estado.fase==2 and observador.j.missoes.estado.jato.fase==2,12.),"voo iniciou pela ação DECOLAR host e remoto"):quit(1);return
 for op in [V.EIXO_PITCH+4,V.EIXO_CURVA+3]:
  if g==h:h.acao(R.INICIO+op)
  else:g.usar.rpc_id(1,R.INICIO+op)
  await create_timer(.2).timeout
 if not check(await wait_ok(func():return estado.altura>=5. and observador.j.missoes.estado.jato.altura>=4. and absf(estado.voo.curva-.5)<.001,10.),"eixos e altura replicados"):quit(1);return
 check(observador.j.missoes.estado.jato.voo.pos.distance_to(estado.voo.pos)<20.,"posição aérea sincronizada")
 check(h.j.tempo<antes and absf(h.j.tempo-observador.j.tempo)<2.5,"relogio avancou e sincronizado")
 for n in guests:
  check(n.ativo and n.rede and n.j.jogadores.keys()==h.j.jogadores.keys(),"participante recebeu estado "+str(n.local_id))
 print("JATO_ENET_RESULT ", "PASS" if fail==0 else "FAIL"," participantes ",total," falhas=",fail)
 for n in scenes:
  n.saindo_da_sala=true;n.rede=false;n.set_process(false);n.set_physics_process(false)
  if n.multiplayer.multiplayer_peer!=null:n.multiplayer.multiplayer_peer.close()
 await process_frame
 for n in scenes:
  set_multiplayer(null,n.get_parent().get_path());n.get_parent().queue_free()
 await process_frame
 quit(0 if fail==0 else 1)

