extends CanvasLayer
const R=preload("res://jato_rota.gd")
const Modelo=preload("res://jato_modelo.gd")
const V=preload("res://jato_voo.gd")
var voo_hud
var fuga_final_vista=false
var decolagem_vista=false
var previa=false
var orbita_yaw=0.
var orbita_alt=0.
var orbita_dedos={}
var orbita_mouse=false
var orbita_mouse_pos=Vector2.ZERO
var orbita_touch_ms=-10000
var n
var cena
var camera
var barra=HFlowContainer.new()
var legenda=Label.new()
var vista=1
var assinatura=""
var entrada=-1.
var fuga=-1.
var viu=false
var som
var donos={}
var botoes={}
var painel_antes=false
var anterior
var passos={}
var sentidos={}
var andando_visual={}
var toques_jato={}
var marcador:Label3D
var vidro_original={}



func iniciar(noite):
	process_priority=50
	criar_radio()
	n=noite
	layer=49
	add_child(barra)
	barra.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	barra.offset_top=-109
	barra.offset_left=12
	barra.offset_right=-12
	barra.alignment=FlowContainer.ALIGNMENT_CENTER
	add_child(legenda)
	legenda.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	legenda.offset_top=12
	legenda.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	legenda.add_theme_constant_override("outline_size",7)
	legenda.add_theme_color_override("font_outline_color",Color("0a182a"))
	legenda.mouse_filter=Control.MOUSE_FILTER_IGNORE
	voo_hud=preload("res://jato_voo_hud.gd").new()
	add_child(voo_hud)
	voo_hud.hide()
	voo_hud.comando.connect(func(op):apertar(op))

func botao(id,texto):
	var b=Button.new()
	b.text=texto
	b.custom_minimum_size=Vector2(88,46)
	b.focus_mode=Control.FOCUS_NONE
	# No aeroporto, eventos passam exclusivamente por entrada_tecla.
	# O botão do portal na cidade mantém o clique GUI original.
	if id!=0:b.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var st=StyleBoxFlat.new()
	st.bg_color=Color("15283aef")
	st.border_color=Color("67ccde")
	st.border_width_bottom=2
	st.set_corner_radius_all(7)
	st.content_margin_left=12
	st.content_margin_right=12
	b.add_theme_stylebox_override("normal",st)
	b.pressed.connect(apertar.bind(id))
	barra.add_child(b)
	botoes[id]=b

func apertar(id):
	if id==20:
		vista=vista%3+1
		orbita_yaw=0.
		orbita_alt=0.
	elif id==46:orbita_yaw=0.;orbita_alt=0.
	else:n.acao(R.INICIO+id)

func girar_camera(d:Vector2):
	orbita_yaw=wrapf(orbita_yaw-d.x*.008,-PI,PI)
	orbita_alt=clampf(orbita_alt+d.y*.006,-.55,.65)

func orbitar(e:InputEvent)->bool:
	if not is_instance_valid(cena) or previa or entrada>=0. or fuga>=0.:return false
	var s=n.j.missoes.estado.get("jato",{})
	if not s.get("bancos",{}).has(n.local_id):return false
	if e is InputEventKey and e.pressed and not e.echo:
		if e.keycode==KEY_BRACKETLEFT:girar_camera(Vector2(40,0));return true
		if e.keycode==KEY_BRACKETRIGHT:girar_camera(Vector2(-40,0));return true
		if e.keycode==KEY_HOME:orbita_yaw=0.;orbita_alt=0.;return true
	if e is InputEventScreenTouch:
		orbita_touch_ms=Time.get_ticks_msec()
		if e.canceled or not e.pressed:
			if orbita_dedos.has(e.index):orbita_dedos.erase(e.index);return true
			return false
		if orbita_dedos.has(e.index):return true
		if barra.visible and barra.get_global_rect().has_point(e.position):return false
		orbita_dedos[e.index]=e.position
		return true
	if e is InputEventScreenDrag and orbita_dedos.has(e.index):
		orbita_touch_ms=Time.get_ticks_msec()
		girar_camera(e.position-Vector2(orbita_dedos[e.index]))
		orbita_dedos[e.index]=e.position
		return true
	if e is InputEventMouseButton and e.button_index in [MOUSE_BUTTON_LEFT,MOUSE_BUTTON_RIGHT]:
		if e.device==InputEvent.DEVICE_ID_EMULATION and (not orbita_dedos.is_empty() or Time.get_ticks_msec()-orbita_touch_ms<350):return false
		if barra.visible and barra.get_global_rect().has_point(e.position) and e.pressed:return false
		orbita_mouse=e.pressed
		orbita_mouse_pos=e.position
		return true
	if e is InputEventMouseMotion and orbita_mouse:
		girar_camera(e.position-orbita_mouse_pos)
		orbita_mouse_pos=e.position
		return true
	return false

func entrada_tecla(e):
	if is_instance_valid(voo_hud) and voo_hud.entrada(e):
		get_viewport().set_input_as_handled()
		return
	if orbitar(e):
		get_viewport().set_input_as_handled()
		return
	if e is InputEventKey and e.pressed and not e.echo:
		var op={KEY_C:20,KEY_W:8,KEY_S:9,KEY_A:10,KEY_D:11,KEY_SPACE:12,KEY_E:2,KEY_F:3,KEY_P:4,KEY_1:6,KEY_2:7,KEY_ESCAPE:1}.get(e.keycode,-1)
		if botoes.has(15) or botoes.has(16):
			op={KEY_W:15,KEY_UP:15,KEY_S:16,KEY_DOWN:16,KEY_E:17,KEY_P:4,KEY_F:5,KEY_C:20,KEY_1:6,KEY_2:7}.get(e.keycode,-1)
		elif e.keycode==KEY_E and botoes.has(14):op=14
		if botoes.has(op):apertar(op)
	if e is InputEventMouseButton:
		if e.device==InputEvent.DEVICE_ID_EMULATION and Time.get_ticks_msec()-orbita_touch_ms<250:
			get_viewport().set_input_as_handled()
			return
		if e.button_index==MOUSE_BUTTON_LEFT:
			for op in botoes:
				if op!=0 and botoes[op].get_global_rect().has_point(e.position):
					get_viewport().set_input_as_handled()
					if e.pressed:apertar(op)
					return
	if e is InputEventScreenTouch:
		if not e.pressed or e.canceled:
			if toques_jato.has(e.index):
				toques_jato.erase(e.index)
				get_viewport().set_input_as_handled()
			return
		orbita_touch_ms=Time.get_ticks_msec()
		if toques_jato.has(e.index):
			get_viewport().set_input_as_handled()
			return
		for op in botoes:
			if botoes[op].get_global_rect().has_point(e.position):
				toques_jato[e.index]=op
				get_viewport().set_input_as_handled()
				apertar(op)
				return

func preparar_modelo(s):
	if not is_instance_valid(cena):
		cena=Modelo.new()
		n.add_child(cena)
		cena.montar(true)
		cena.animar(s,.016)
		marcador=Label3D.new()
		marcador.name="InteracaoJato"
		marcador.billboard=BaseMaterial3D.BILLBOARD_ENABLED
		marcador.pixel_size=.0045
		marcador.font_size=44
		marcador.outline_size=11
		marcador.modulate=Color("ffe6ad")
		marcador.visibility_range_end=16.
		cena.add_child(marcador)
		vidro_original.clear()
		for o in cena.exterior+cena.acabamentos:
			if o.name in ["Cabine__PBR_Cabine_marfin","Exterior__PBR_Pintura_perolada"]:
				var original=o.get_active_material(0)
				if original is StandardMaterial3D:
					var acabamento=original.duplicate()
					var interno=o.name.begins_with("Cabine")
					acabamento.albedo_color=Color("b4aa98") if interno else Color("d4dae1")
					acabamento.roughness=.68 if interno else .32
					o.material_override=acabamento
			if "Vidro" in str(o.name) and o.mesh!=null:
				var mat=o.get_active_material(0)
				if mat is StandardMaterial3D:
					var transparente=mat.duplicate()
					transparente.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
					transparente.albedo_color=Color(.38,.54,.68,.10)
					transparente.roughness=.16
					transparente.cull_mode=BaseMaterial3D.CULL_DISABLED
					vidro_original[o]=[o.material_override,transparente]
func abrir():
	n.limpar_toques()
	painel_antes=n.painel.visible
	n.painel.hide()
	anterior=get_viewport().get_camera_3d()
	preparar_modelo(n.j.missoes.estado.get("jato",R.novo()))
	previa=false
	if is_instance_valid(marcador):marcador.hide()
	barra.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	barra.offset_top=-109
	barra.offset_left=12
	barra.offset_right=-12
	camera=Camera3D.new()
	cena.add_child(camera)
	camera.environment=null # mesma luz e atmosfera da cidade real
	camera.fov=61
	camera.near=.07
	camera.far=108. if n.visao.mobile_web else 640.
	camera.make_current()
	som=AudioStreamPlayer.new()
	var wav=AudioStreamWAV.new()
	wav.mix_rate=22050
	wav.format=AudioStreamWAV.FORMAT_16_BITS
	var dados=PackedByteArray()
	dados.resize(44100)
	var rng=RandomNumberGenerator.new()
	rng.seed=90
	for i in 22050:
		var a=TAU*i/22050.
		dados.encode_s16(i*2,int(6200*sin(80*a)+2400*sin(160*a)+920*sin(721*a)+rng.randf_range(-1400,1400)))
	wav.data=dados
	wav.loop_mode=AudioStreamWAV.LOOP_FORWARD
	wav.loop_end=22050
	som.stream=wav
	cena.add_child(som)
	som.play()

func fechar():
	restaurar_detalhes()
	if is_instance_valid(voo_hud):voo_hud.cancelar_entrada()
	orbita_dedos.clear()
	orbita_mouse=false
	orbita_yaw=0.
	orbita_alt=0.
	if is_instance_valid(voo_hud):voo_hud.hide()
	if previa:
		if is_instance_valid(cena):cena.queue_free()
		cena=null
		previa=false
		return
	if is_instance_valid(cena):
		if is_instance_valid(som):som.stop()
		for corpo in donos:
			if is_instance_valid(corpo):
				corpo.global_transform=donos[corpo][0]
				corpo.visible=donos[corpo][1]
				corpo.process_mode=donos[corpo][2]
		donos.clear()
		passos.clear()
		sentidos.clear()
		andando_visual.clear()
		toques_jato.clear()
		if is_instance_valid(anterior):anterior.make_current()
		cena.queue_free()
		cena=null
		n.painel.visible=painel_antes
		entrada=-1.
		fuga=-1.
		fuga_final_vista=false
		decolagem_vista=false
		camera=null
		assinatura=""

func configurar(s,id):
	var bordo=s.bancos.has(id)
	var piloto=s.piloto==id
	var pe=R.andando(s,id)
	var ponto=R.ponto(s,id)
	var chave=str([bordo,piloto,s.etapa,s.porta,s.cabine,s.fase,s.piloto,s.tecnico,pe,ponto,R.todos_sentados(s),R.livre_corredor(s,id,R.ENTRADA),s.get("fuga_confirmada",0.)>0.])
	if assinatura==chave:return
	assinatura=chave
	for b in barra.get_children():
		barra.remove_child(b)
		b.queue_free()
	botoes.clear()
	if not bordo:
		if s.etapa<3 and not s.tecnico:botao(2,R.ETAPAS[s.etapa])
		if s.etapa==3 and not s.porta and R.parado(s) and R.livre_corredor(s,id,R.ENTRADA):botao(3,"Embarcar")
		botao(1,"Voltar à praça")
	else:
		botao(20,"Câmera • C")
		if R.parado(s):
			if pe:
				if ponto>0 and not (ponto==1 and s.cabine):botao(15,"Frente")
				if ponto<R.CORREDOR.size()-1 and not (ponto==0 and s.cabine):botao(16,"Fundos")
				if ponto in R.LINHAS and not piloto:botao(17,"Sentar")
				if ponto==R.ENTRADA and not s.porta:botao(5,"Desembarcar")
				if ponto in [0,R.ENTRADA] and (not s.cabine or piloto and ponto==0) and (not s.piloto or piloto):botao(4,"Pilotar")
			else:
				botao(14,"Levantar")
			if piloto:
				botao(6,"Abrir porta" if s.porta else "Trancar porta")
				botao(7,"Abrir cabine" if s.cabine else "Trancar cabine")
				if not s.cabine:botao(13,"Ceder comando")
		# Direção/potência/decolagem agora são instrumentos dedicados, não a fila antiga.
		if (piloto and s.porta and s.cabine and R.todos_sentados(s)) or s.fase==2:
			if botoes.has(20):
				var camera_bt=botoes[20]
				botoes.erase(20)
				barra.remove_child(camera_bt)
				camera_bt.queue_free()
	# Nenhum corte durante reparos, embarque, rolamento ou decolagem.
	entrada=-1.
	if s.fase!=2:
		fuga=-1.
		fuga_final_vista=false
	if s.fase==2 and not fuga_final_vista:fuga=-1.
	if s.fase==2 and s.get("fuga_confirmada",0.)>0. and not fuga_final_vista:
		fuga=0.
		fuga_final_vista=true

func visao_do_piloto(s,id,bordo):
	return bordo and vista in [1,2] and entrada<0 and fuga<0

# Uma animação sentada determinística, criada uma vez por rig.
# Quadril desce, coxas ficam quase horizontais, joelhos dobram, pés no piso.
# Sem deslocar/escala o esqueleto ou alterar as malhas das skins.
static func clip_sentado(corpo:Node3D,anim:AnimationPlayer)->String:
	if anim.has_animation("jato/sentado"):return "jato/sentado"
	var rig:Skeleton3D=null
	for r in corpo.find_children("*","Skeleton3D",true,false):
		if r.find_bone("root")>=0 and r.find_bone("upperleg01_L")>=0 and r.find_bone("lowerleg01_R")>=0:
			rig=r;break
	if rig==null:return "Sentar" if anim.has_animation("Sentar") else "Respirar"
	var raiz_anim=anim.get_node(anim.root_node)
	if raiz_anim==null:return "Respirar"
	var pref=str(raiz_anim.get_path_to(rig))
	var poses:Array[Transform3D]=[]
	var clip=Animation.new();clip.resource_name="Sentado dentro do jatinho";clip.length=1.;clip.loop_mode=Animation.LOOP_LINEAR
	for i in rig.get_bone_count():
		var nome=rig.get_bone_name(i)
		var rest=rig.get_bone_rest(i)
		var g=rig.get_bone_global_rest(i)
		var parent=rig.get_bone_parent(i)
		var par=Transform3D.IDENTITY if parent<0 else poses[parent]
		var basis=g.basis
		var alvo=Vector3.ZERO
		var child=-1
		var lado=1. if nome.ends_with("_L") else -1.
		if "upperleg" in nome:
			child=rig.find_bone("lowerleg01_L" if lado>0 else "lowerleg01_R")
			alvo=Vector3(.035*lado,-.095,.42)
		elif "lowerleg" in nome:
			child=rig.find_bone("foot_L" if lado>0 else "foot_R")
			alvo=Vector3(.02*lado,-.45,.055)
		elif "upperarm" in nome:
			child=rig.find_bone("lowerarm01_L" if lado>0 else "lowerarm01_R")
			alvo=Vector3(.055*lado,-.27,.065)
		elif "lowerarm" in nome:
			child=rig.find_bone("wrist_L" if lado>0 else "wrist_R")
			alvo=Vector3(-.025*lado,-.025,.24)
		if child>=0:
			var origem=rig.get_bone_global_rest(child).origin-g.origin
			if origem.length_squared()>.00001:basis=Basis(Quaternion(origem.normalized(),alvo.normalized()))*basis
		var local_basis=par.basis.inverse()*basis
		var local_pos=rest.origin
		if nome=="root":local_pos.y=.58 if rig.get_bone_count()==17 else .55
		var pose=Transform3D(local_basis,local_pos)
		poses.append(par*pose)
		var caminho=NodePath(pref+":"+nome)
		var tp=clip.add_track(Animation.TYPE_POSITION_3D);clip.track_set_path(tp,caminho);clip.position_track_insert_key(tp,0.,local_pos)
		var tr=clip.add_track(Animation.TYPE_ROTATION_3D);clip.track_set_path(tr,caminho);clip.rotation_track_insert_key(tr,0.,local_basis.get_rotation_quaternion())
		var ts=clip.add_track(Animation.TYPE_SCALE_3D);clip.track_set_path(ts,caminho);clip.scale_track_insert_key(ts,0.,local_basis.get_scale())
	var lib=AnimationLibrary.new();lib.add_animation("sentado",clip);anim.add_animation_library("jato",lib)
	return "jato/sentado"

func quadro(dt):
	atualizar_radio()
	var u=n.j.jogadores.get(n.local_id,{})
	if not u.has("aeroporto") or u.get("hp",0)<=0 or u.get("capturado",false):
		if not previa:fechar()
		var state=n.j.missoes.estado.get("jato",R.novo())
		var pode_visual=not u.is_empty() and u.get("hp",0)>0 and R.proximo_visual(n.j,u,65.)
		if pode_visual:
			preparar_modelo(state)
			cena.animar(state,dt)
			previa=true
		else:fechar()
		var perto=pode_visual and R.proximo_interacao(n.j,u,state)
		var perto_alvo=pode_visual and u.p.distance_to(R.ponto_reparo(state) if state.etapa<3 else V.saida_cabine(state))<16. and R.pode(n.j,u) and state.fase==0
		var reparando=state.tecnico!=0
		if is_instance_valid(marcador) and pode_visual:
			var p=R.ponto_reparo(state) if state.etapa<3 else V.saida_cabine(state)
			marcador.position=Vector3(p.x,2.4,p.y)
			marcador.visible=perto_alvo
			marcador.text=R.ETAPAS[state.etapa] if state.etapa<3 else "EMBARCAR"
			if reparando:marcador.text+=" • %.1f s"%state.resta
		var chave_ground=str([perto,state.etapa,reparando,state.porta,state.fase])
		visible=perto and not reparando
		barra.visible=visible
		barra.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
		barra.offset_top=75
		barra.offset_bottom=126
		barra.offset_left=12
		barra.offset_right=-12
		legenda.text=""
		if assinatura!=chave_ground:
			for b in barra.get_children():
				barra.remove_child(b)
				b.queue_free()
			botoes.clear()
			assinatura=chave_ground
			if perto and not reparando:
				if state.etapa<3:botao(2,R.ETAPAS[state.etapa])
				elif not state.porta and R.livre_corredor(state,n.local_id,R.ENTRADA):botao(3,"Embarcar")
		return false
	var s=n.j.missoes.estado.get("jato")
	if s==null:return false
	visible=true
	if not is_instance_valid(camera):abrir()
	if is_instance_valid(voo_hud):
		voo_hud.atualizar(s,s.piloto==n.local_id and R.todos_sentados(s))
		barra.visible=not voo_hud.visible
	var id=n.local_id
	configurar(s,id)
	var bordo=s.bancos.has(id)
	if bordo:cena.cabine()
	elif is_instance_valid(cena.interior):
		cena.interior.queue_free()
		cena.interior=null
	cena.animar(s,dt)
	# Interpolação só visual. Os pontos e a validação permanecem no host.
	for uid in passos.keys():
		if not R.andando(s,uid):
			passos.erase(uid);sentidos.erase(uid);andando_visual.erase(uid)
	for uid in s.get("corredor",{}):
		var alvo_p=cena.corredor(R.ponto(s,uid))
		var atual:Vector3=passos.get(uid,alvo_p)
		var dz=alvo_p.z-atual.z
		if absf(dz)>.015:sentidos[uid]=signf(dz)
		andando_visual[uid]=absf(dz)>.035
		passos[uid]=atual.move_toward(alvo_p,maxf(.0,dt)*1.42)

	som.volume_db=-23.+s.v*.19 if s.etapa or s.tecnico else -44.
	som.pitch_scale=.74+s.v*.016
	var pe=R.andando(s,id)
	var assento=cena.lugar(s.bancos.get(id,0))
	if pe:assento=passos.get(id,cena.corredor(R.ponto(s,id)))
	var olho=assento+Vector3(0,1.44 if s.piloto==id else 1.34,-.13)
	if cena.executivo!=null:
		olho=assento+Vector3(0,1.34 if s.piloto==id else 1.20,-.19)
		var dentro=visao_do_piloto(s,id,bordo)
		for o in cena.exterior:o.visible=true
		for o in cena.acabamentos:o.visible=bordo or not s.porta
		for o in vidro_original:
			if is_instance_valid(o):o.material_override=vidro_original[o][1] if dentro else vidro_original[o][0]
	if pe:olho=assento+Vector3(0,1.53,0)
	var pos=Vector3(-13,4,-11)
	var alvo=Vector3(0,2.25,0)
	var texto="MINEIRÃO   •   "+(R.ETAPAS[s.etapa] if s.etapa<3 else "Aeronave pronta")
	if s.tecnico:
		texto+="   %.1f s"%s.resta
		if s.etapa==0:
			pos=Vector3(-5,3.6,2)
			alvo=Vector3(-2,2.8,5)
		elif s.etapa==1:
			pos=Vector3(-6,2,-5)
			alvo=Vector3(-1,2,-3.5)
	if bordo:
		texto=("PILOTO" if s.piloto==id else "POLTRONA %d"%s.bancos[id])+"   •   %d a bordo   •   %dP"%[s.bancos.size(),vista]
		if pe:texto="CORREDOR  •  "+("Cabine do piloto" if R.ponto(s,id)==0 else ("Porta principal" if R.ponto(s,id)==R.ENTRADA else "Passageiros"))+"   •   %d/8 poltronas   •   %dP"%[mini(8,s.bancos.size()-(1 if s.piloto else 0)),vista]
		if s.fase==1:texto="ESTACIONAMENTO • %d / %d m • %s"%[roundi(s.z),roundi(V.PISTA),"Segure ↑ ou toque DECOLAR" if V.pode_decolar(s) else s.get("voo",{}).get("aviso","Acelere e mantenha ↑")]
		if s.fase==0 and s.piloto==id and s.get("voo",{}).get("aviso","")!="":texto=s.voo.aviso
		match vista:
			1:
				camera.fov=71.
				pos=olho
				var direcao=-1. if s.bancos[id]<5 else 1.
				alvo=olho+Vector3(0,.045 if s.piloto==id else -.06,direcao*2.)
			2:
				# Câmera de cabine ao nível dos olhos, frontal/diagonal, nunca acima do teto.
				camera.fov=79.
				var sentido=-1. if s.bancos[id]<5 else 1.
				pos=Vector3(0.02,2.60,assento.z+sentido*1.20)
				alvo=assento+Vector3(0,1.10,.03)
				if cena.executivo and s.piloto==id:
					pos=Vector3(.67,2.62,-7.35)
					alvo=assento+Vector3(0,1.04,.03)
			3:
				camera.fov=66.
				pos=Vector3(0,7.2,21.) if s.fase==2 else Vector3(0,5.2,19.5)
				alvo=Vector3(0,2.15,0)
		if pe and vista in [1,2]:
			var sentido=float(sentidos.get(id,1.))
			if vista==1:
				pos=assento+Vector3(0,1.48,0)
				alvo=pos+Vector3(0,-.08,sentido*1.2)
			else:
				pos=Vector3(.03,2.52,clampf(assento.z-sentido*1.2,-7.6,4.15))
				alvo=assento+Vector3(0,1.15,.02)
		if fuga>=0:
			fuga+=dt
			pos=Vector3(-18,4,-12).lerp(Vector3(-7,7,23),smoothstep(0.,4.8,fuga))
			alvo=Vector3(0,2,0)
			texto=("Fuga • Belo Horizonte" if fuga_final_vista else "Decolagem • Belo Horizonte")+" • %.0f m"%s.altura
			if fuga>4.8 and not fuga_final_vista:fuga=-1.
		if s.fase==2 and fuga<0:texto="PILOTO • VOO LIVRE" if s.piloto==id else "PASSAGEIRO • VOO"
		if entrada<0. and fuga<0.:
			if vista==3:
				# Órbita total ao redor do avião, elevação limitada acima do solo.
				pos=pos.rotated(Vector3.UP,orbita_yaw)
				pos.y=clampf(pos.y+orbita_alt*15.,3.5,22.)
			elif vista==1:
				# Na cabine, roda o olhar em vez de atravessar paredes/poltronas.
				var direcao_olhar=(alvo-pos).normalized().rotated(Vector3.UP,orbita_yaw)
				var horizontal=Vector3(direcao_olhar.x,0.,direcao_olhar.z).normalized()
				var inclinacao=clampf(asin(clampf(direcao_olhar.y,-1.,1.))+orbita_alt,-.85,.85)
				alvo=pos+horizontal*cos(inclinacao)*2.+Vector3.UP*sin(inclinacao)*2.
			else:
				# Pequena panorâmica 2P dentro do volume da cabine, mantendo o avatar enquadrado.
				pos.x=clampf(pos.x+sin(orbita_yaw)*.27,-.78,.78)
				pos.y=clampf(pos.y+orbita_alt*.20,2.35,2.80)
		if vista==3 and entrada<0. and fuga<0.:
			# Órbita estabilizada na direção, independente de roll/pitch do manche.
			var t=Transform3D(Basis(Vector3.UP,cena.aviao.rotation.y),cena.aviao.position)
			pos=t*pos
			alvo=t*alvo
		else:
			pos=cena.aviao.transform*pos
			alvo=cena.aviao.transform*alvo
	else:
		pos=cena.aviao.transform*pos
		alvo=cena.aviao.transform*alvo
	if n.visao.mobile_web:
		# Limita prédios distantes sem mudar framebuffer, nitidez ou física.
		var alcance=92. if n.visao.pressao_gpu else 132.
		camera.far=sqrt(alcance*alcance+pos.y*pos.y)+12.
	n.cidade.visible=preload("res://visibilidade_regioes.gd").visivel(-60.,60.,pos.z,pos.z,minf(camera.far,420.))
	for bairro in n.bairros:
		bairro.visible=preload("res://visibilidade_regioes.gd").bairro_visivel(bairro,pos.z,pos.z,camera.far)
	if n.visao.mobile_web and n.visao.pressao_gpu and s.fase==2:
		if n.cidade.visible:limitar_detalhes(n.cidade)
		for setor in n.bairros:
			if setor.visible:limitar_detalhes(setor)
	elif not setores_voo.is_empty():restaurar_detalhes()
	if vista==3:pos.y=maxf(pos.y,2.2)
	camera.position=pos
	var cima=Vector3.UP
	if vista!=3 and fuga<0. and entrada<0.:
		cima=cena.aviao.global_basis.y.normalized()
	camera.look_at(cena.to_global(alvo),cima)
	for uid in n.atores:
		var corpo=n.atores[uid][0]
		if not is_instance_valid(corpo):continue
		if not donos.has(corpo):donos[corpo]=[corpo.global_transform,corpo.visible,corpo.process_mode]
		var bordo_uid=s.bancos.has(uid)
		var em_pe=R.andando(s,uid)
		var sentado=bordo_uid and not em_pe
		if not bordo_uid:continue
		corpo.visible=not (uid==id and vista==1 and fuga<0)
		if not corpo.visible:continue
		corpo.process_mode=Node.PROCESS_MODE_INHERIT
		var anim=n.atores[uid][1]
		var clipe=clip_sentado(corpo,anim) if sentado else "Interagir"
		if em_pe:
			clipe="Marcha" if andando_visual.get(uid,false) else "Respirar"
			if not anim.has_animation(clipe):clipe="Respirar" if anim.has_animation("Respirar") else "Idle"
		anim.speed_scale=1.0
		if anim.has_animation(clipe) and anim.current_animation!=clipe:
			anim.play(clipe,.14)
			if sentado:anim.advance(0.)
		var p=cena.lugar(s.bancos[uid])+Vector3.DOWN*(.0 if cena.executivo else .39) if sentado else [Vector3(-3,0,4),Vector3(-3,0,-3.5),Vector3(-2,0,-5)][mini(s.etapa,2)]
		if em_pe:p=passos.get(uid,cena.corredor(R.ponto(s,uid)))
		corpo.global_position=cena.aviao.to_global(p)
		var ang=PI if sentado else PI/2
		if sentado and cena.executivo and s.bancos[uid]>=5:ang=0.
		if em_pe:ang=0. if sentidos.get(uid,1.)>0. else PI
		corpo.rotation=Vector3(cena.aviao.rotation.x if sentado else 0.,ang+cena.aviao.rotation.y,cena.aviao.rotation.z if sentado else 0.)
	legenda.text=texto
	return true

# Aplicado após o AnimationPlayer. O Skeleton3D restaura a pose ao fim do quadro.
class AjusteMotor extends SkeletonModifier3D:
	var modelo
	var alcance=0.
	func _process_modification():
		if not is_instance_valid(modelo) or not modelo.manutencao.visible:return
		var rig=get_skeleton()
		var ferramenta=modelo.chave_motor.to_global(Vector3(0,-.21,0))
		var apoio=modelo.manutencao.to_global(Vector3(-.105,0,-.11))
		for lado in ["_R","_L"]:
			var a=rig.find_bone("upperarm01"+lado)
			var b=rig.find_bone("lowerarm01"+lado)
			var c=rig.find_bone("wrist"+lado)
			if mini(a,mini(b,c))<0:continue
			var ombro=rig.get_bone_global_pose(a).origin
			var cotovelo=rig.get_bone_global_pose(b).origin
			var punho=rig.get_bone_global_pose(c).origin
			var alvo=rig.to_local(ferramenta if lado=="_R" else apoio)
			var eixo=ombro.direction_to(alvo)
			var l=ombro.distance_to(cotovelo)
			var m=cotovelo.distance_to(punho)
			if minf(l,m)<.001:continue
			var d=clampf(alvo.distance_to(ombro)-.055,absf(l-m)+.001,l+m-.001)
			var x=(l*l-m*m+d*d)/(2.*d)
			var baixo=rig.global_basis.inverse()*Vector3(0,-1,.45 if lado=="_R" else -.45)
			var dobra=baixo.slide(eixo).normalized()
			var meio=ombro+eixo*x+dobra*sqrt(maxf(0.,l*l-x*x))
			for par in [[a,b,meio],[b,c,ombro+eixo*d]]:
				var pose=rig.get_bone_global_pose(par[0])
				var origem=pose.origin.direction_to(rig.get_bone_global_pose(par[1]).origin)
				var destino=pose.origin.direction_to(par[2])
				if not origem.is_normalized() or not destino.is_normalized():continue
				pose.basis=Basis(Quaternion(origem,destino))*pose.basis
				rig.set_bone_global_pose(par[0],pose)
			if lado=="_R":alcance=rig.to_global(rig.get_bone_global_pose(c).origin).distance_to(ferramenta)

var ajuste_motor:AjusteMotor
var mecanico:Node3D
func _process(_dt):
	if is_instance_valid(botao_radio) and botao_radio.visible and Time.get_ticks_msec()-radio_quadro>800:
		botao_radio.hide()
		if radio_web!=null:radio_web.sair()
	if not previa or not is_instance_valid(cena) or not is_instance_valid(cena.manutencao) or not cena.manutencao.visible:
		if is_instance_valid(ajuste_motor):ajuste_motor.active=false
		return
	var id=n.j.missoes.estado.get("jato",{}).get("tecnico",0)
	if not n.atores.has(id):return
	var ator=n.atores[id][0]
	if not is_instance_valid(ator):return
	if mecanico!=ator or not is_instance_valid(ajuste_motor):
		if is_instance_valid(ajuste_motor):ajuste_motor.active=false
		mecanico=ator
		ajuste_motor=null
		for rig in ator.find_children("*","Skeleton3D",true,false):
			if rig.find_bone("wrist_R")<0:continue
			ajuste_motor=rig.get_node_or_null("MecanicoJato")
			if not ajuste_motor:
				ajuste_motor=AjusteMotor.new()
				ajuste_motor.name="MecanicoJato"
				rig.add_child(ajuste_motor)
			break
	if not is_instance_valid(ajuste_motor):return
	ajuste_motor.modelo=cena
	ajuste_motor.active=true
	var tempo=3.-float(n.j.missoes.estado.jato.resta)
	var peso=smoothstep(0.,.32,tempo)*smoothstep(0.,.24,3.-tempo)
	ajuste_motor.influence=peso
	var alvo=cena.aviao.to_global(Vector3(-3.14,0,5.55))
	alvo.y=ator.global_position.y
	ator.global_position=ator.global_position.lerp(alvo,peso)
	ator.rotation.y=lerp_angle(ator.rotation.y,PI/2,peso)

# Só na câmera aérea sob pressão. Preserva os volumes dos prédios e o chão.
var alcances_voo={}
var setores_voo={}
func limitar_detalhes(setor):
	if setores_voo.has(setor):return
	setores_voo[setor]=true
	for malha in setor.find_children("*","GeometryInstance3D",true,false):
		if not (malha is MeshInstance3D or malha is MultiMeshInstance3D):continue
		if malha.visibility_range_begin>0. or malha.visibility_parent!=NodePath(""):continue
		var caixa=malha.global_transform*malha.get_aabb()
		var tamanho=caixa.size
		if tamanho.y>6. or caixa.get_longest_axis_size()>32.:continue
		var limite=clampf(18.+caixa.get_longest_axis_size()*.9,20.,45.)
		var original=malha.visibility_range_end
		if original>0. and original<=limite:continue
		alcances_voo[malha]=original
		malha.visibility_range_end=limite

func restaurar_detalhes():
	for malha in alcances_voo:
		if is_instance_valid(malha):malha.visibility_range_end=alcances_voo[malha]
	alcances_voo.clear()
	setores_voo.clear()

var camada_radio:CanvasLayer
var botao_radio:Button
var radio_ms=-1000
var radio_quadro=-2000
var radio_web
func criar_radio():
	camada_radio=CanvasLayer.new()
	camada_radio.layer=53
	add_child(camada_radio)
	botao_radio=Button.new()
	botao_radio.name="RadioLJ"
	botao_radio.text="LJ   RÁDIO"
	botao_radio.focus_mode=Control.FOCUS_NONE
	botao_radio.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var fundo=StyleBoxFlat.new()
	fundo.bg_color=Color("0a2338ec")
	fundo.border_color=Color("60d6dc")
	fundo.set_border_width_all(2)
	fundo.set_corner_radius_all(14)
	botao_radio.add_theme_stylebox_override("normal",fundo)
	botao_radio.add_theme_color_override("font_color",Color("dcfbff"))
	camada_radio.add_child(botao_radio)
	botao_radio.hide()
	if OS.has_feature("web"):radio_web=JavaScriptBridge.get_interface("bhRadioJatinho")

static func dados_radio(s,u,id,tempo):
	var bordo=s.bancos.has(id)
	var pos=s.voo.pos if s.fase==2 and s.has("voo") else V.pos_pista(s.x,s.z)
	var d=0. if bordo else Vector3(pos.x-u.p.x,s.altura,pos.y-u.p.y).length()
	return {"aBordo":bordo,"distancia":d,"inicioEpoch":s.get("radio_inicio",0.),"faixa":s.get("radio_lj",0),"posicao":maxf(0.,float(s.get("radio_relogio",tempo))-tempo),"controle":not u.get("k",false) and (bordo or (s.fase==0 and d<=14.))}

func atualizar_radio():
	radio_quadro=Time.get_ticks_msec()
	if not is_instance_valid(botao_radio):return
	var agora=Time.get_ticks_msec()
	if agora-radio_ms<180:return
	radio_ms=agora
	var u=n.j.jogadores.get(n.local_id,{})
	if u.is_empty():return
	var s=n.j.missoes.estado.get("jato",R.novo())
	var dados=dados_radio(s,u,n.local_id,n.j.tempo)
	var tam=get_viewport().get_visible_rect().size
	var k=clampf(minf(tam.x/844.,tam.y/390.),.86,2.6)
	botao_radio.visible=(dados.aBordo or dados.distancia<=14. or (dados.faixa>0 and dados.distancia<300.)) and u.get("hp",0)>0
	botao_radio.position=Vector2(maxf(14.,tam.x*.055),tam.y*.285)
	botao_radio.add_theme_font_size_override("font_size",roundi(15*k))
	botao_radio.size=Vector2(112*k,maxf(46.,48*k))
	botao_radio.text="LJ   RÁDIO" if dados.faixa==0 else "LJ   ●  FM"
	if radio_web!=null:
		var pedido=int(radio_web.receber(JSON.stringify(dados)))
		if pedido>=0 and pedido<=16 and dados.controle:n.acao(R.INICIO+R.RADIO+pedido)

func _input(e):
	if not is_instance_valid(botao_radio) or not botao_radio.is_visible_in_tree():return
	var toque=e is InputEventScreenTouch
	if not toque and not (e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT):return
	if not e.pressed:return
	if not botao_radio.get_global_rect().has_point(e.position):return
	get_viewport().set_input_as_handled()
	if radio_web!=null:
		if is_instance_valid(voo_hud):voo_hud.cancelar_entrada()
		radio_web.abrir()

func _exit_tree():
	if radio_web!=null:radio_web.sair()
