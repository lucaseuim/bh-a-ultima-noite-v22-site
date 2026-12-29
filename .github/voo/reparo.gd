extends SceneTree
const R=preload("res://jato_rota.gd")
const V=preload("res://jato_voo.gd")
var fail=0
var total=0
func _initialize():call_deferred("run")
func ok(c,m):
 total+=1
 if c:print("MINEIRAO_PASS ",m)
 else:fail+=1;push_error("MINEIRAO_FAIL "+m)
 return c
func wait_ok(f,secs):
 var d=Time.get_ticks_msec()+int(secs*1000.)
 while Time.get_ticks_msec()<d:
  if f.call():return true
  await process_frame
 return false
func caminhar(n,u,p):
 for i in 1800:
  if u.p.distance_to(p)<.20:break
  n.j.mover(u,u.p.direction_to(p),false,1./60.)
 return u.p.distance_to(p)<.45
func toque(n,i,p,pressionado):
 var e=InputEventScreenTouch.new();e.position=p;e.index=i;e.pressed=pressionado;e.device=InputEvent.DEVICE_ID_EMULATION;n._input(e)
func click(n,id,i=6):
 n.desenhar(.016)
 if not ok(n.jato_hud.botoes.has(id),"botão contextual "+str(id)):return false
 await process_frame
 var p=n.jato_hud.botoes[id].get_global_rect().get_center()
 toque(n,i,p,true);toque(n,i,p,false)
 await process_frame
 return true
func snap(n,name):
 if name not in ["antes","depois"]:return
 n.desenhar(.016)
 await process_frame
 await RenderingServer.frame_post_draw
 var im=root.get_texture().get_image()
 ok(not im.is_empty() and im.save_png(OS.get_environment("MINEIRAO_CAPTURE")+"/"+name+".png")==OK,"imagem "+name)
func ray_plane_clear(h):
 var cam=h.camera
 var orig=cam.global_position
 var dir=-cam.global_basis.z
 for name in ["Exterior__PBR_Pintura_perolada","Cabine__PBR_Cabine_marfin"]:
  var m=h.cena.executivo.find_child(name,true,false)
  if not is_instance_valid(m):return false
  var inv=m.global_transform.affine_inverse()
  var o=inv*orig;var d=(inv.basis*dir).normalized()
  var faces=m.mesh.get_faces()
  for k in range(0,faces.size(),3):
   var hit=Geometry3D.ray_intersects_triangle(o,d,faces[k],faces[k+1],faces[k+2])
   if hit!=null and (m.to_global(hit)-orig).length()<8.:
    print("RAY_HIT ",name," ",h.cena.aviao.to_local(m.to_global(hit)))
    return false
 return true
func run():
 create_timer(420.).timeout.connect(func():push_error("MINEIRAO_TIMEOUT");quit(9))
 var n=load("res://Noite.tscn").instantiate()
 n.adiar_mapa=true;n.adiar_montagem=true;root.size=Vector2i(896,414)
 root.add_child(n);current_scene=n
 await process_frame
 n.sala.chave_dono=Crypto.new().generate_rsa(1024);n.sala.visual=652;n.sincronizar_atalhos_lucas()
 for b in n.atalhos_lucas_menu:
  if b.text=="Lucas • teste completo":b.pressed.emit();break
 if not ok(await wait_ok(func():return n.ativo and n.j.unido and n.j.ensaio_lucas,95.),"menu original e mapa unificado"):quit(1);return
 n.j.preparo=0.
 var u=n.j.jogadores[1]
 u.visual=652
 var camera=n.cam
 for bairro in n.bairros:ok(bairro.find_child("AerodromoPampulha",true,false)==null,"sem mapa aeroporto separado")
 # Acesso pelo estacionamento EXTERNO, sem atravessar o portão cercado.
 var provis=R.novo();provis.fase=2;n.j.missoes.estado.jato=provis
 var livres=0;var bloqueios=[]
 for z in range(-11,37):
  for x in [-1.05,0.,1.05]:
   var ponto=V.pos_pista(x,z)
   if n.j.livre(ponto,false,0):livres+=1
   else:bloqueios.append(ponto)
 n.j.missoes.estado.erase("jato")
 print("CORREDOR_REAL ",livres," pontos bloqueados ",bloqueios)
 if not ok(bloqueios.is_empty() and V.BOCA.x>0 and V.frente().y<-.99,"corredor de fuselagem livre e bico voltado ao norte"):quit(1);return
 u.p=Vector2(-5.9,192.);u.margem_segura=u.p;u.andar_cine=0;u.elevador=0.
 var s=R.novo()
 var motor=R.ponto_reparo(s)
 if not ok(caminhar(n,u,Vector2(motor.x,192.)),"chegou na esplanada externa sem usar portão"):print("POS ",u.p);quit(1);return
 if not ok(caminhar(n,u,motor),"até motor fisicamente"):print("POS ",u.p," alvo ",motor);quit(1);return
 n.desenhar(.016)
 ok(not u.has("aeroporto") and n.get_viewport().get_camera_3d()==camera,"câmera normal a pé")
 ok(is_instance_valid(n.jato_hud.cena) and n.jato_hud.cena.aviao.position.distance_to(Vector3(V.BOCA.x,0,V.BOCA.y))<.01,"GLB estacionado no mapa real")
 ok(n.jato_hud.cena.find_child("FundoAereoBaixoCusto",true,false)==null,"sem terreno artificial")
 await snap(n,"mineirao_pedestre")
 if not await click(n,2):quit(1);return
 if not ok(n.j.missoes.estado.has("jato"),"ação real local criou missão"):quit(1);return
 s=n.j.missoes.estado.jato
 if not ok(s.tecnico==1 and not u.has("aeroporto"),"reparo iniciou sem capturar personagem"):quit(1);return
 # Caminhar para longe cancela reparo; cenário e avatar continuam normais.
 if not ok(caminhar(n,u,motor+Vector2(-3.5,0)),"pode se mover ao reparar"):quit(1);return
 R.passo(n.j,1./60.)
 if not ok(await wait_ok(func():return s.tecnico==0,4.) and s.etapa==0,"cancelamento por distância"):quit(1);return
 if not ok(caminhar(n,u,motor),"retorno ao motor"):quit(1);return
 for i in range(3):
  var alvo=R.ponto_reparo(s)
  if not ok(caminhar(n,u,Vector2(motor.x,alvo.y)) and caminhar(n,u,alvo),"caminhou ao componente "+str(i)):print("POS ",u.p," alvo ",alvo);quit(1);return
  if not await click(n,2):quit(1);return
  if i==0:
   R.passo(n.j,.65)
   n.desenhar(.016)
   await process_frame
   var hud_motor=n.jato_hud
   var visor=Camera3D.new()
   n.add_child(visor)
   var centro=hud_motor.cena.aviao.to_global(Vector3(-2.85,1.42,5.55))
   visor.global_position=centro+Vector3(-1.72,.39,-1.85)
   visor.look_at(centro)
   visor.make_current()
   await snap(n,"motor")
   if hud_motor.ajuste_motor!=null:print("DIST_MAO ",hud_motor.ajuste_motor.alcance)
   else:print("SEM_AJUSTE")
   R.passo(n.j,.28)
   await snap(n,"motor2")
   camera.make_current();visor.queue_free()
  for tick in 185:
   if not s.tecnico:break
   R.passo(n.j,1./60.)
  if not ok(await wait_ok(func():return s.etapa==i+1,12.),"reparo real "+str(i)):quit(1);return
  ok(not u.has("aeroporto") and n.get_viewport().get_camera_3d()==camera,"continua normal etapa "+str(i))
 var porta=V.saida_cabine(s)
 if not ok(caminhar(n,u,porta),"aproximação escada principal"):quit(1);return
 if not await click(n,3):quit(1);return
 if not ok(u.has("aeroporto") and s.bancos.has(1) and n.jato_hud.entrada<0.,"embarque direto sem cutscene"):quit(1);return
 # Caminha até a primeira fila, senta de verdade e se levanta novamente.
 for op in [16,16,16,17]:
  if not await click(n,op):quit(1);return
 n.jato_hud.vista=2;n.desenhar(.016);await create_timer(.35).timeout
 var avatar=n.atores[1][0];var anim=n.atores[1][1]
 ok(anim.current_animation=="jato/sentado" and not R.andando(s,1),"King/skin sentada na poltrona, clip real")
 await snap(n,"passageiro_2p")
 if not await click(n,14):quit(1);return
 ok(R.andando(s,1),"levantou da poltrona")
 for op in [15,15,15]:
  if not await click(n,op):quit(1);return
 if not await click(n,4):quit(1);return
 n.jato_hud.vista=1;n.desenhar(.016);ok(ray_plane_clear(n.jato_hud),"1P tem abertura física no para-brisa");await snap(n,"piloto_1p")
 n.jato_hud.vista=2;n.desenhar(.016);await create_timer(.35).timeout;ok(n.atores[1][1].current_animation=="jato/sentado","piloto realmente sentado no cockpit");await snap(n,"piloto_2p")
 n.jato_hud.vista=3;n.desenhar(.016);await snap(n,"piloto_3p")
 var h=n.jato_hud
 ok(h.fuga<0. and h.entrada<0. and h.camera.global_position.is_finite(),"câmera de piloto sem cinematográfica")
 if not await click(n,6):quit(1);return
 if not await click(n,7):quit(1);return
 n.desenhar(.016);await process_frame
 var hud=h.voo_hud
 ok(hud.visible,"painel de pilotagem")
 s.fase=2;s.altura=18.;s.voo.pos=Vector2(5,24);s.v=0.;s.potencia=0
 h.vista=3;h.orbita_yaw=0.
 n.j.missoes.estado.jato_demo=false
 for modo in ["antes","depois"]:
  n.visao.mobile_web=modo=="depois"
  n.visao.pressao_gpu=true
  h.camera.far=640.
  for i in 3:
   s.voo.pos=Vector2(5,24);s.altura=18.;s.voo.rumo=0.
   n.desenhar(.016)
   await process_frame
  await snap(n,modo)
  print("MEDIDA ",modo," far=",h.camera.far," draws=",Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)," pos=",h.camera.position)
 print("DETALHES ",h.alcances_voo.size())
 h.restaurar_detalhes()
 print("RESULTADO ",total," ",fail)
 quit(0 if fail==0 else 1)
