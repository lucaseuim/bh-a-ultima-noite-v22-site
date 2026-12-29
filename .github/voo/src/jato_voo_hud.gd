extends Control
const V=preload("res://jato_voo.gd")
signal comando(op:int)
var s={}
var piloto=false
var joystick=Vector2.ZERO
var eixo=Vector2i.ZERO
var ultimo_pot=-1
var dedos={}
var mouse_controle=""
var hold_keys={}
var ultimo_touch_ms=-10000
var ultimo_sync_ms=0
var ultima_fase=-1
var botoes={}
var rotulo:Label
var centro=Vector2.ZERO
var trilho=Rect2()
var escala=1.0
var raio=116.0
var raio_eixo=70.0
var mapa=Rect2()
var apoio=Rect2()
var layout_key=""
var painel_estilo:StyleBoxFlat
var trilho_estilo:StyleBoxFlat
var manete_estilo:StyleBoxFlat
var normal_estilo:StyleBoxFlat
var ativo_estilo:StyleBoxFlat
const COR=Color("93e2ec")
const PAINEL=Color("0b202beb")
func _skin(fundo:Color,borda:Color,esp: int=2)->StyleBoxFlat:
 var p=StyleBoxFlat.new()
 p.bg_color=fundo;p.border_color=borda;p.set_border_width_all(esp);p.set_corner_radius_all(16)
 return p
func _ready():
 set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT);mouse_filter=Control.MOUSE_FILTER_IGNORE
 rotulo=Label.new()
 rotulo.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER;rotulo.add_theme_font_size_override("font_size",23);rotulo.add_theme_constant_override("outline_size",6);rotulo.mouse_filter=Control.MOUSE_FILTER_IGNORE
 add_child(rotulo)
 painel_estilo=_skin(PAINEL,Color("729cae"),1);trilho_estilo=_skin(Color("081720"),Color("365968"),1);manete_estilo=_skin(Color("b6e3ed"),Color("def8ff"),1)
 normal_estilo=_skin(Color("102c3de8"),Color("729cae"));ativo_estilo=_skin(Color("286176"),COR)
 for x in [["DECOLAR",12],["FREIO",36],["TREM",V.TREM],["FUGIR",V.SAIR_CIDADE],["PORTA",6],["CABINE",7],["CÂMERA",20],["CENTRAR",46]]:
  var b=Button.new();b.text=x[0];b.focus_mode=Control.FOCUS_NONE;b.mouse_filter=Control.MOUSE_FILTER_IGNORE
  b.add_theme_stylebox_override("normal",normal_estilo)
  b.add_theme_stylebox_override("hover",_skin(Color("20465be8"),COR))
  b.add_theme_stylebox_override("pressed",_skin(Color("286176"),COR))
  b.add_theme_stylebox_override("disabled",_skin(Color("111f29c0"),Color("405561"),1))
  b.add_theme_color_override("font_color",Color("eaf7ff"));b.add_theme_color_override("font_disabled_color",Color("8e9da6"))
  b.add_theme_color_override("font_pressed_color",Color.WHITE)
  b.pressed.connect(func():comando.emit(x[1]))
  b.text="\n"+b.text
  b.draw.connect(_icone.bind(b,x[1]))
  add_child(b);botoes[x[1]]=b
 resized.connect(_layout)
 _layout()
func _icone(b:Button,op:int):
 var c=Color("8296a1") if b.disabled else COR
 b.draw_set_transform(Vector2(b.size.x*.5,b.size.y*.31),0.,Vector2.ONE*escala*1.45)
 var linhas=[]
 match op:
  20:
   linhas=[[-12,-6,-6,-6,-4,-9,4,-9,6,-6,12,-6,12,8,-12,8,-12,-6]]
   b.draw_arc(Vector2.ZERO,4,0,TAU,24,c,2,true)
  46:
   b.draw_arc(Vector2.ZERO,8,0,TAU,28,c,2,true)
   linhas=[[-12,0,-5,0],[5,0,12,0],[0,-12,0,-5],[0,5,0,12]]
  6,7:
   linhas=[[-7,-2,-7,9,7,9,7,-2,-7,-2],[0,2,0,5]]
   b.draw_arc(Vector2(0,-2),5,PI,TAU,20,c,2,true)
  36:
   b.draw_arc(Vector2.ZERO,8,0,TAU,28,c,2,true)
   linhas=[[-2,-4,-2,4],[2,-4,2,4]]
   for a in [0.,PI]:b.draw_arc(Vector2.ZERO,12,a-.7,a+.7,16,c,2,true)
  12,24:
   linhas=[[-11,3,-7,6,11,-5],[-1,2,-7,-6,4,-1],[4,0,3,7],[-12,10,12,10]]
  23:
   linhas=[[-10,-9,10,-9],[0,-9,0,1]]
   b.draw_arc(Vector2(0,5),5,0,TAU,20,c,2,true)

 for l in linhas:
  var pts=PackedVector2Array()
  for i in range(0,l.size(),2):pts.append(Vector2(l[i],l[i+1]))
  b.draw_polyline(pts,c,2,true)
 b.draw_set_transform(Vector2.ZERO)

func _layout():
 var tela=Vector2(get_window().size)
 var chave=str(size)+str(tela)+str(piloto)+str(s.get("fase",0))+str(is_zero_approx(s.get("v",0.)))
 if chave==layout_key:return
 layout_key=chave
 # Design space adapts continuously to logical viewport; leave safe margin on both sides.
 var proporcao=minf(tela.x/maxf(size.x,1.),tela.y/maxf(size.y,1.))
 escala=clampf(maxf(minf(size.x/1600.,size.y/740.),44./maxf(87.*proporcao,1.)),.48,1.6)
 var a=escala
 var margem=minf(74.*a,size.x*.061);var base=size.y-42.*a
 var bw=138.*a;var bh=96.*a;var gap=10.*a
 raio=154.*a;raio_eixo=86.*a
 centro=Vector2(margem+raio,base-raio)
 var direita=size.x-margem
 var bx=direita-2.*bw-gap
 var ids=[20,46,36,V.TREM,12,V.SAIR_CIDADE]
 if not piloto:ids=[20,46]
 elif s.get("fase",0)==0 and is_zero_approx(s.get("v",0.)):ids=[20,46,36,12,6,7]
 for op in botoes:
  var b:Button=botoes[op]
  b.visible=ids.has(op)
  if not b.visible:continue
  var i=ids.find(op)
  # First row above the other actions; center/camera remain always together.
  var linhas=ceili(float(ids.size())/2.)
  b.position=Vector2(bx+float(i%2)*(bw+gap),0.)
  # Integer division explicitly, to prevent staggered rows.
  var row=floori(float(i)/2.)
  b.position.y=base-(linhas-row)*bh-(linhas-1-row)*gap
  b.size=Vector2(bw,bh)
  b.add_theme_font_size_override("font_size",roundi(20.*a))
 var top=base-3.*bh-2.*gap
 trilho=Rect2(bx-120.*a,top+37.*a,86.*a,3.*bh+2.*gap-83.*a)
 apoio=Rect2(trilho.position-Vector2(14.,37.)*a,Vector2(114.,308.)*a)
 mapa=Rect2(size.x-284.*a-margem,100.*a,284.*a,109.*a)
 rotulo.position=Vector2(0,48.*a);rotulo.size=Vector2(size.x,39.*a)
 rotulo.add_theme_font_size_override("font_size",roundi(23.*a))
 queue_redraw()
func atualizar(estado,eh_piloto:bool):
 s=estado
 var novo=eh_piloto and s.get("porta",false) and s.get("cabine",false)
 if piloto and not novo:
  cancelar_entrada();joystick=Vector2.ZERO;eixo=Vector2i.ZERO
 piloto=novo
 visible=piloto or s.get("fase",0)==2
 if not visible:return
 V.preparar(s)
 var a=s.voo
 var pos:Vector2=a.pos if s.fase==2 else V.pos_pista(s.x,s.z)
 rotulo.text="%s  •  %03d km/h  |  ALT %03d m  |  RUMO %03d°"%[V.localidade(pos),roundi(s.v*3.6),roundi(s.altura),posmod(roundi(rad_to_deg(-a.rumo)),360)]
 if piloto and ultima_fase!=-1 and ultima_fase!=s.fase and (dedos.values().has("joystick") or mouse_controle=="joystick" or not hold_keys.is_empty()):
  comando.emit(V.EIXO_CURVA+eixo.x+2);comando.emit(V.EIXO_PITCH+eixo.y+2)
 if piloto and s.fase==1 and s.potencia>0:
  rotulo.text+="  •  "+("DECOLANDO" if a.get("decolar_solicitado",false) else "↑ MÁX.")
 ultima_fase=s.fase
 _layout()
 for op in botoes:
  var b:Button=botoes[op]
  b.disabled=(op==V.SAIR_CIDADE and not V.pode_escapar(s)) or (op==12 and s.fase==2) or (op==V.TREM and s.fase!=2)
  if op==V.TREM:b.text="\nTREM ↓" if a.trem else "\nTREM ↑"


 queue_redraw()
func _texto(font:Font,p:Vector2,txt:String,w:float,fs:int,c:Color):
 draw_string(font,p,txt,HORIZONTAL_ALIGNMENT_CENTER,w,roundi(fs*escala),c)
func _draw():
 if not visible or not s.has("voo"):return
 var a=s.voo
 var k=escala;var azul=COR;var font=ThemeDB.fallback_font
 if piloto:
  draw_circle(centro,raio,Color("0b202bd9"),true,-1.,true)
  draw_arc(centro,raio-2.*k,0.,TAU,64,Color("91b5c5"),2.*k,true)
  draw_arc(centro,raio-13.*k,0.,TAU,64,Color("426777"),1.5*k,true)
  for i in range(16):
   var d=Vector2.from_angle(float(i)*TAU/16.)
   draw_line(centro+d*(raio-8.*k),centro+d*(raio-(20. if i%4==0 else 13.)*k),azul if i%4==0 else Color("72909e"),1.5*k,true)
  draw_line(centro-Vector2(72,0)*k,centro+Vector2(72,0)*k,Color("496d7b"),1.5*k,true)
  draw_line(centro-Vector2(0,72)*k,centro+Vector2(0,72)*k,Color("496d7b"),1.5*k,true)
  _texto(font,centro+Vector2(-83,-109)*k,"SUBIR ↑",166.*k,21,azul)
  _texto(font,centro+Vector2(-83,127)*k,"DESCER ↓" if s.fase==2 else "RÉ ↓",166.*k,21,azul)
  _texto(font,centro+Vector2(-140,9)*k,"‹",31.*k,27,azul)
  _texto(font,centro+Vector2(109,9)*k,"›",31.*k,27,azul)
  var ponta=centro+joystick*raio_eixo
  draw_line(centro,ponta,azul,5.*k,true)
  draw_circle(ponta,46.*k,Color("183b4d"),true,-1.,true)
  draw_arc(ponta,44.*k,0.,TAU,40,azul,2.5*k,true)
  draw_circle(ponta,19.*k,Color("326274"),true,-1.,true)
  draw_line(ponta-Vector2(7,0)*k,ponta+Vector2(7,0)*k,Color("e7f6fb"),2.*k,true)
  draw_line(ponta-Vector2(0,7)*k,ponta+Vector2(0,7)*k,Color("e7f6fb"),2.*k,true)
  draw_style_box(painel_estilo,apoio)
  draw_style_box(trilho_estilo,trilho)
  var y=trilho.end.y-float(s.potencia)*trilho.size.y/4.
  draw_rect(Rect2(trilho.position.x+9.*k,y,trilho.size.x-18.*k,maxf(1.,trilho.end.y-y-4.*k)),Color("397987"))
  for i in range(5):
   var yy=lerpf(trilho.end.y,trilho.position.y,float(i)/4.)
   draw_line(Vector2(trilho.position.x+7.*k,yy),Vector2(trilho.position.x+19.*k,yy),azul,1.5*k,true)
   draw_line(Vector2(trilho.end.x-19.*k,yy),Vector2(trilho.end.x-7.*k,yy),azul,1.5*k,true)
  draw_style_box(manete_estilo,Rect2(trilho.position.x-3.*k,y-10.*k,trilho.size.x+6.*k,20.*k))
  _texto(font,Vector2(apoio.position.x,apoio.position.y+25.*k),"POTÊNCIA",apoio.size.x,16,azul)
  _texto(font,Vector2(apoio.position.x,apoio.end.y-12.*k),"%d%%"%[s.potencia*25],apoio.size.x,24,Color.WHITE)
 var r=mapa;draw_style_box(painel_estilo,r)
 var mapa_area=Rect2(-240.,-240.,1280.,790.)
 var esc=Vector2((r.size.x-14.*k)/1280.,(r.size.y-14.*k)/790.);var origem=r.position+Vector2(7.,7.)*k
 var pos=(origem+((a.pos if s.fase==2 else V.pos_pista(s.x,s.z))-mapa_area.position)*esc).clamp(r.position+Vector2(3,3),r.end-Vector2(3,3))
 var pista_a=origem+(V.BOCA-mapa_area.position)*esc
 draw_line(pista_a,pista_a+V.frente()*V.PISTA*esc,Color("e0e4e6"),3.*k)
 for target in V.ROTA:
  var v=origem+(target.p-mapa_area.position)*esc
  draw_circle(v,3.*k,azul);draw_string(font,v+Vector2(5,0)*k,target.nome,HORIZONTAL_ALIGNMENT_LEFT,-1,roundi(14*k),azul)
 draw_circle(pos,4.*k,Color("fff2ab"));draw_line(pos,pos+Vector2(-sin(a.rumo),-cos(a.rumo))*12.*k,Color("fff2ab"),2.*k)
 draw_string(font,Vector2(34.,109.)*k,"TREM "+("BAIXO" if a.trem else "RECOLHIDO"),HORIZONTAL_ALIGNMENT_LEFT,-1,roundi(19*k),azul)
func enviar_eixo(v:Vector2):
 joystick=v.limit_length()
 var q=Vector2i(clampi(roundi(joystick.x*2.),-2,2),clampi(roundi(-joystick.y*2.),-2,2))
 # Histerese ao redor do centro para não oscilar durante uma curva.
 if absf(joystick.y)>.16 and absf(joystick.y)<.25 and eixo.y*joystick.y<0.:q.y=signi(eixo.y)
 if q.x!=eixo.x:comando.emit(V.EIXO_CURVA+q.x+2)
 if q.y!=eixo.y:comando.emit(V.EIXO_PITCH+q.y+2)
 eixo=q;queue_redraw()
func enviar_pot(p:Vector2):
 var q=clampi(roundi((trilho.end.y-p.y)/trilho.size.y*4.),0,4)
 if q!=ultimo_pot:ultimo_pot=q;comando.emit(V.POT_ABS+q)
func tipo_em(pos:Vector2)->String:
 if piloto and pos.distance_to(centro)<=raio+5.*escala:return "joystick"
 if piloto and trilho.grow(12.*escala).has_point(pos):return "pot"
 for op in botoes:
  if botoes[op].visible and botoes[op].get_global_rect().has_point(pos):return str(op)
 return ""
func mover(tipo:String,pos:Vector2):
 if tipo=="joystick":enviar_eixo((pos-centro)/raio_eixo)
 elif tipo=="pot":enviar_pot(pos)
func apertar(tipo:String,pos:Vector2):
 if tipo in ["joystick","pot"]:mover(tipo,pos)
 elif tipo.is_valid_int() and botoes.has(int(tipo)) and not botoes[int(tipo)].disabled:
  botoes[int(tipo)].add_theme_stylebox_override("normal",ativo_estilo)
  comando.emit(int(tipo))
func soltar(tipo:String):
 if tipo=="joystick":enviar_eixo(Vector2.ZERO)
 if tipo=="pot":ultimo_pot=-1
 if tipo.is_valid_int() and botoes.has(int(tipo)):botoes[int(tipo)].add_theme_stylebox_override("normal",normal_estilo)
func entrada(e:InputEvent)->bool:
 if not visible:return false
 if e is InputEventKey and e.keycode in [KEY_C,KEY_HOME]:
  if e.pressed and not e.echo:comando.emit(20 if e.keycode==KEY_C else 46)
  return true
 if e is InputEventKey and piloto:
  var k=e.keycode
  if k in [KEY_UP,KEY_DOWN,KEY_LEFT,KEY_RIGHT,KEY_A,KEY_D]:
   if e.pressed:hold_keys[k]=true
   else:hold_keys.erase(k)
   enviar_eixo(Vector2(float(hold_keys.has(KEY_RIGHT) or hold_keys.has(KEY_D))-float(hold_keys.has(KEY_LEFT) or hold_keys.has(KEY_A)),float(hold_keys.has(KEY_DOWN))-float(hold_keys.has(KEY_UP))))
   return true
  if e.pressed and not e.echo and k in [KEY_W,KEY_S,KEY_G,KEY_SPACE]:
   var op={KEY_W:V.POT_ABS+mini(4,s.potencia+1),KEY_S:V.POT_ABS+maxi(0,s.potencia-1),KEY_G:V.TREM,KEY_SPACE:12}[k]
   comando.emit(op);return true
 if e is InputEventScreenTouch:
  ultimo_touch_ms=Time.get_ticks_msec()
  if e.canceled or not e.pressed:
   if dedos.has(e.index):soltar(dedos[e.index]);dedos.erase(e.index);return true
   return false
  var tipo=tipo_em(e.position)
  if tipo=="":return false
  if dedos.values().has(tipo):return true
  dedos[e.index]=tipo;apertar(tipo,e.position);return true
 if e is InputEventScreenDrag and dedos.has(e.index):
  ultimo_touch_ms=Time.get_ticks_msec()
  mover(dedos[e.index],e.position);return true
 if e is InputEventMouseButton:
  var tipo=tipo_em(e.position)
  if e.device==InputEvent.DEVICE_ID_EMULATION and (not dedos.is_empty() or Time.get_ticks_msec()-ultimo_touch_ms<350):return tipo!="" or mouse_controle!=""
  if e.button_index!=MOUSE_BUTTON_LEFT:return false
  if e.pressed and tipo!="":mouse_controle=tipo;apertar(tipo,e.position);return true
  if not e.pressed and mouse_controle!="":soltar(mouse_controle);mouse_controle="";return true
 if e is InputEventMouseMotion and mouse_controle!="":mover(mouse_controle,e.position);return true
 return false

func cancelar_entrada():
 if piloto and eixo!=Vector2i.ZERO:enviar_eixo(Vector2.ZERO)
 dedos.clear();hold_keys.clear();mouse_controle="";ultimo_pot=-1
 for op in botoes:botoes[op].add_theme_stylebox_override("normal",normal_estilo)


func _notification(what):
 if what==NOTIFICATION_APPLICATION_FOCUS_OUT or what==NOTIFICATION_APPLICATION_PAUSED:
  cancelar_entrada()

