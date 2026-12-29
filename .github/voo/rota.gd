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
 if not OS.has_environment("MINEIRAO_CAPTURE"):return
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
 create_timer(190.).timeout.connect(func():push_error("MINEIRAO_TIMEOUT");quit(9))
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
 if not ok(await wait_ok(func():return s.tecnico==0,4.) and s.etapa==0,"cancelamento por distância"):quit(1);return
 if not ok(caminhar(n,u,motor),"retorno ao motor"):quit(1);return
 for i in range(3):
  var alvo=R.ponto_reparo(s)
  if not ok(caminhar(n,u,Vector2(motor.x,alvo.y)) and caminhar(n,u,alvo),"caminhou ao componente "+str(i)):print("POS ",u.p," alvo ",alvo);quit(1);return
  if not await click(n,2):quit(1);return
  if not ok(await wait_ok(func():return s.etapa==i+1,7.),"reparo real "+str(i)):quit(1);return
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
 var pot=hud.trilho.position+Vector2(hud.trilho.size.x*.5,2.)
 toque(n,1,pot,true);toque(n,1,pot,false)
 toque(n,2,hud.centro+Vector2(0,-55),true)
 Engine.max_fps=20
 if not ok(await wait_ok(func():return s.fase==2,10.),"decolagem imediata em espaço do estacionamento"):print("STATE ",s);quit(1);return
 ok(s.z<V.PISTA-3. and s.altura>0. and h.fuga<0. and s.voo.pos.y<V.BOCA.y and V.heading_delta(s.voo.rumo,0.)<.1,"subiu para o norte, antes do fim e sem cinemática")
 if not ok(await wait_ok(func():return s.altura>=22.,10.),"altitude sobe com manche"):quit(1);return
 toque(n,2,hud.centro+Vector2(0,-55),false)
 Engine.max_fps=0
 var rumo=s.voo.rumo
 var p0=s.voo.pos
 toque(n,3,hud.centro+Vector2(55,0),true)
 await create_timer(.7).timeout
 toque(n,3,hud.centro+Vector2(55,0),false)
 ok(wrapf(s.voo.rumo-rumo,-PI,PI)<-.25 and s.voo.pos.x>p0.x,"direita vira direita partindo ao norte")
 rumo=s.voo.rumo
 toque(n,3,hud.centro+Vector2(-55,0),true)
 await create_timer(.7).timeout
 toque(n,3,hud.centro+Vector2(-55,0),false)
 ok(wrapf(s.voo.rumo-rumo,-PI,PI)>.25,"esquerda vira esquerda")
 h.vista=3;h.girar_camera(Vector2(196,0));n.desenhar(.016)
 var origem=h.camera.global_position
 h.girar_camera(Vector2(196,0));n.desenhar(.016)
 ok(origem.distance_to(h.camera.global_position)>15.,"órbita exterior real")
 await snap(n,"voo_3p")
 h.vista=1;h.orbita_yaw=0.;h.orbita_alt=0.;n.desenhar(.016)
 await snap(n,"voo_1p")
 h.vista=2;n.desenhar(.016)
 await snap(n,"voo_2p")
 ok(not h.cena.has_node("FundoAereoBaixoCusto"),"sem novo mapa em voo")
 # Navegação real por controle e sobrevoo de dois bairros.
 for alvo in [Vector2(5.,114.),Vector2.ZERO]:
  var prazo=Time.get_ticks_msec()+45000
  while s.voo.pos.distance_to(alvo)>42. and Time.get_ticks_msec()<prazo:
   var d=alvo-s.voo.pos
   var erro=wrapf(s.voo.rumo-atan2(-d.x,-d.y),-PI,PI)
   var q=clampi(roundi(erro*2.),-2,2)
   if absf(erro)>.16 and q==0:q=1 if erro>0 else -1
   n.acao(R.INICIO+V.EIXO_CURVA+q+2)
   await create_timer(.12).timeout
  if not ok(s.voo.pos.distance_to(alvo)<=42.,"sobrevoou "+str(alvo)):quit(1);return
  n.acao(R.INICIO+V.EIXO_CURVA+2)
  h.vista=3;n.desenhar(.016);await snap(n,"bairro_"+str(alvo.y))
 # Fixture separada para testar pouso no estacionamento, sem alegar rota completa de volta.
 s.voo.pos=V.BOCA+V.frente()*2.;s.voo.rumo=V.RUMO_PISTA;s.voo.vertical=0.;s.voo.curva=0.;s.voo.nariz=0.;s.voo.trem=true
 s.altura=2.;s.v=12.;s.potencia=0
 n.acao(R.INICIO+V.EIXO_PITCH)
 if not ok(await wait_ok(func():return s.fase==0 and s.voo.pousou,12.),"pouso físico e parada no estacionamento"):print("STATE ",s);quit(1);return
 ok(s.z>2. and s.z<V.PISTA and s.altura==0.,"pouso sem reinício")
 # Fixture segue em voo para confirmar a única cinemática permitida.
 s.fase=2;s.v=35.;s.potencia=4
 # Final: apenas a fuga explicitamente confirmada inicia a câmera especial.
 s.voo.pos=Vector2(810.,160.);s.altura=35.
 n.acao(R.INICIO+V.SAIR_CIDADE)
 n.desenhar(.016)
 ok(h.fuga>=0. and h.fuga_final_vista,"única cinematográfica é final da fuga")
 ok(n._assinatura_checkpoint(true).is_empty(),"teste sem salvar")
 print("MINEIRAO_RESULT ",total," checks ",fail," falhas")
 quit(0 if fail==0 else 1)
