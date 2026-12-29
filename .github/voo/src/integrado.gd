extends SceneTree
const H=preload("res://jato_voo_hud.gd")
const V=preload("res://jato_voo.gd")
const R=preload("res://jato_rota.gd")
var erros=0
var total=0
var comandos=[]
func _initialize():call_deferred("run")
func ok(c,m):
 total+=1
 if not c:erros+=1;push_error("HUD_FAIL "+m)
 else:print("HUD_PASS ",m)
func touch(h,i,p,b):
 var e=InputEventScreenTouch.new();e.index=i;e.position=p;e.pressed=b
 return h.entrada(e)
func drag(h,i,p):
 var e=InputEventScreenDrag.new();e.index=i;e.position=p
 return h.entrada(e)
func run():
 var h=H.new();root.add_child(h);h.comando.connect(func(op):comandos.append(op))
 var painel=preload("res://jato_painel.gd").new()
 root.add_child(painel)
 painel.cena=Node3D.new()
 painel.add_child(painel.cena)
 painel.barra.hide()
 painel.add_child(painel.barra)
 painel.add_child(painel.legenda)
 h.comando.connect(func(op):
  if op in [20,46]:painel.apertar(op))
 var s=R.novo();s.porta=true;s.cabine=true;s.fase=2;s.v=25.;s.altura=12.;s.potencia=2
 V.preparar(s)
 s.bancos[1]=0
 painel.n={"local_id":1,"j":{"missoes":{"estado":{"jato":s}}}}
 for dims in [Vector2i(896,414),Vector2i(844,390),Vector2i(812,375),Vector2i(932,430),Vector2i(667,375),Vector2i(568,320)]:
  root.size=dims
  await process_frame
  h.atualizar(s,true)
  await process_frame
  h.atualizar(s,true)
  var escala=Vector2(dims)/h.size
  var a=Rect2(Vector2.ZERO,h.size)
  var v=[]
  for op in h.botoes:
   var b=h.botoes[op]
   if not b.visible:continue
   var box=b.get_global_rect()
   v.append(box)
   ok(a.encloses(box) and (box.size*escala).x>=43. and (box.size*escala).y>=43.,"alvo toque "+str(dims)+" "+str(op)+" "+str(box.size*escala))
   ok(h.tipo_em(box.get_center())==str(op),"hitbox "+str(op))
  for i in range(v.size()):
   for j in range(i+1,v.size()):ok(not v[i].intersects(v[j]),"sem colisao de botoes")
   ok(not v[i].intersects(h.trilho.grow(12.*h.escala)),"sem sobrepor manete")
  ok(a.encloses(Rect2(h.centro-Vector2.ONE*h.raio,Vector2.ONE*h.raio*2.)) and a.encloses(h.trilho),"manche e potencia dentro da tela")
  ok(h.centro.x+h.raio < h.size.x*.34 and h.trilho.position.x>h.size.x*.54,"centro do cenario preservado")
  comandos.clear()
  var pot=h.trilho.get_center();pot.y=h.trilho.position.y+1
  ok(touch(h,0,h.centro+Vector2(0,-h.raio_eixo),true) and touch(h,1,pot,true),"multitouch simultaneo")
  ok(comandos.has(V.EIXO_PITCH+4) and comandos.has(V.POT_ABS+4),"subir e potencia maxima")
  var inicial=painel.vista
  for i in 3:
   var p=h.botoes[20].get_global_rect().get_center()
   touch(h,2,p,true);touch(h,2,p,false)
   ok(painel.vista==(inicial+i)%3+1 and h.dedos.size()==2,"camera com dois dedos no voo")
  var t=InputEventScreenTouch.new();t.index=3;t.pressed=true;t.position=h.size*.5
  ok(not h.entrada(t) and painel.orbitar(t),"centro livre para orbitar")
  var d=InputEventScreenDrag.new();d.index=3
  for i in 4:
   d.position=t.position+Vector2((i+1)*TAU/.032,0)
   painel.orbitar(d)
   ok(absf(wrapf(painel.orbita_yaw+(i+1)*PI/2,-PI,PI))<.001,"giro por quadrante")
  t.pressed=false;painel.orbitar(t)
  ok(drag(h,0,h.centro+Vector2(h.raio_eixo,0)) and comandos.has(V.EIXO_CURVA+4),"arrastar direita")
  ok(touch(h,0,h.centro,false) and touch(h,1,pot,false) and h.eixo==Vector2i.ZERO and h.dedos.is_empty(),"soltar dedos independentes")
  for op in h.botoes:
   var b=h.botoes[op]
   if b.visible and not b.disabled:
    comandos.clear();touch(h,2,b.get_global_rect().get_center(),true);touch(h,2,b.get_global_rect().get_center(),false)
    ok(comandos==[op],"botao um comando "+str(op))
  touch(h,0,h.centro+Vector2(h.raio_eixo,0),true)
  h.notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
  ok(h.eixo==Vector2i.ZERO and h.dedos.is_empty(),"perder foco cancela comandos")
  var e=InputEventKey.new();e.keycode=KEY_LEFT;e.pressed=true;h.entrada(e);e.pressed=false;h.entrada(e)
  ok(h.eixo==Vector2i.ZERO,"teclado volta ao centro")
  var m=InputEventMouseButton.new();m.button_index=MOUSE_BUTTON_LEFT;m.position=h.centro+Vector2(h.raio_eixo,0);m.pressed=true;h.entrada(m);m.pressed=false;h.entrada(m)
  ok(h.eixo==Vector2i.ZERO and h.mouse_controle=="","mouse volta ao centro")
  h.atualizar(s,false)
  ok(h.visible and h.botoes[20].visible and h.botoes[46].visible and not h.botoes[36].visible,"passageiro so camera")
  h.atualizar(s,true)
 s.fase=0;s.v=0.
 h.atualizar(s,true)
 ok(h.botoes[6].visible and h.botoes[7].visible and h.botoes[12].visible,"solo portas e decolar")
 s.v=5.
 h.atualizar(s,true)
 ok(not h.botoes[6].visible and not h.botoes[7].visible and h.botoes[12].visible,"rolagem sem portas")
 print("HUD_RESULT ",total," checks ",erros," falhas")
 quit(1 if erros else 0)

