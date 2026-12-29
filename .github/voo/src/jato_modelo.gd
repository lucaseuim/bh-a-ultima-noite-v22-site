extends Node3D
const ARQUIVO="res://jatinho/jatinho.glb"
const V=preload("res://jato_voo.gd")
var integrado=false
var executivo
var acesso
var cockpit
var exterior=[]
var acabamentos=[]
var aviao=Node3D.new()
var escada=Node3D.new()
var divisoria=Node3D.new()
var porta=Node3D.new()
var rodas=Node3D.new()
var interior
var materiais={}
var caixas={}
var branco="e4e8ed"
var vidro="143450"
var inox="7a8795"
var couro="bd966e"
var painel="132032"
var luz="fbe2aa"
var azul="36adff"
var piso
var local_env

func mat(c):
	if materiais.has(c):return materiais[c]
	var m=StandardMaterial3D.new()
	m.albedo_color=Color(c)
	m.metallic=.62 if c in [inox,vidro] else .18
	m.roughness=.18 if c in [branco,vidro] else .48
	if c in [luz,azul,"ff4834","55ffbb"]:
		m.emission_enabled=true
		m.emission=Color(c)
		m.emission_energy_multiplier=2.4
	materiais[c]=m
	return m

func obj(pai,mesh,p,c):
	var o=MeshInstance3D.new()
	o.mesh=mesh
	o.material_override=mat(c)
	o.position=p
	pai.add_child(o)
	return o

func bloco(pai,p,t,c):
	if not caixas.has(t):
		var b=BoxMesh.new()
		b.size=t
		caixas[t]=b
	return obj(pai,caixas[t],p,c)

func oval(pai,p,t,c):
	var b=SphereMesh.new()
	b.radial_segments=20
	b.rings=10
	var o=obj(pai,b,p,c)
	o.scale=t
	return o

func tubo(pai,p,r,r2,h,c):
	var b=CylinderMesh.new()
	b.top_radius=r
	b.bottom_radius=r2
	b.height=h
	b.radial_segments=32
	var o=obj(pai,b,p,c)
	o.rotation.x=PI/2
	return o

func serie(pontos,t,c):
	var mm=MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	var b=BoxMesh.new()
	b.size=t
	b.material=mat(c)
	mm.mesh=b
	mm.instance_count=pontos.size()
	for i in pontos.size():mm.set_instance_transform(i,Transform3D(Basis.IDENTITY,pontos[i]))
	var o=MultiMeshInstance3D.new()
	o.multimesh=mm
	add_child(o)

func agrupar_serra():
	var montes=Node3D.new()
	add_child(montes)
	for o in get_children():
		if o is MeshInstance3D and o.position.z< -980:o.reparent(montes,false)
	agrupar(montes)

func pista():
	piso=bloco(self,Vector3(0,-.15,-310),Vector3(32,.28,710),"333e50")
	var ruido=FastNoiseLite.new()
	ruido.frequency=.3
	var mapa=ruido.get_image(96,96)
	mapa.bump_map_to_normal_map(.65)
	var textura=ImageTexture.create_from_image(mapa)
	piso.material_override.normal_enabled=true
	piso.material_override.normal_texture=textura
	piso.material_override.normal_scale=.22
	piso.material_override.uv1_scale=Vector3(6,100,1)
	bloco(self,Vector3(0,-.45,-300),Vector3(1200,.5,1600),"162b29")
	var tracos=[]
	var luzes=[]
	var limiar=[]
	for i in 42:tracos.append(Vector3(0,.007,-14-i*15))
	for lado in [-1,1]:
		bloco(self,Vector3(lado*12,.003,-310),Vector3(.25,.02,650),branco)
		for i in 65:luzes.append(Vector3(lado*12.6,.08,-i*10))
		for i in 6:limiar.append(Vector3(lado*(2+i*1.6),.01,-20))
		for i in 5:
			bloco(self,Vector3(lado*15,5,4+i*7),Vector3(.4,10,.5),inox)
			bloco(self,Vector3(lado*9,10,4+i*7),Vector3(5,.1,.3),luz)
		bloco(self,Vector3(lado*15.3,5,18),Vector3(.2,10,29),"34445c")
	serie(tracos,Vector3(.28,.02,7),branco)
	serie(luzes,Vector3(.38,.18,.42),azul)
	# Halo e reflexo da baliza na pista molhada sem duplicar a câmera.
	for modo in [0,1]:
		var mesh=QuadMesh.new()
		mesh.size=Vector2(1.35,1.35) if modo==0 else Vector2(.78,4.8)
		var m=StandardMaterial3D.new()
		m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
		m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
		m.blend_mode=BaseMaterial3D.BLEND_MODE_ADD
		m.albedo_color=Color(.11,.59,1.,.65 if modo==0 else .32)
		var grad=GradientTexture2D.new()
		grad.fill=GradientTexture2D.FILL_RADIAL
		grad.fill_from=Vector2(.5,.5)
		grad.fill_to=Vector2(1,.5)
		grad.gradient=Gradient.new()
		grad.gradient.colors=PackedColorArray([Color.WHITE,Color(1,1,1,0)])
		m.albedo_texture=grad
		if modo==0:m.billboard_mode=BaseMaterial3D.BILLBOARD_ENABLED
		mesh.material=m
		var mm=MultiMesh.new()
		mm.transform_format=MultiMesh.TRANSFORM_3D
		mm.mesh=mesh
		mm.instance_count=luzes.size()
		for i in luzes.size():
			var t=Transform3D(Basis.IDENTITY,luzes[i])
			if modo==1:
				t.basis=Basis(Vector3.RIGHT,-PI/2)
				t.origin+=Vector3(0,-.05,1.6)
			mm.set_instance_transform(i,t)
		var halos=MultiMeshInstance3D.new()
		halos.multimesh=mm
		add_child(halos)
	serie(limiar,Vector3(.87,.024,9),branco)
	bloco(self,Vector3(0,10.45,18),Vector3(31,.5,30),inox)
	bloco(self,Vector3(0,5,32),Vector3(31,10,.4),painel)
	var cidade=[]
	var janelas=[]
	var rng=RandomNumberGenerator.new()
	rng.seed=58
	for i in 110:
		var p=Vector3(rng.randf_range(-440,440),rng.randf_range(-25,19),-830-rng.randf_range(0,90))
		cidade.append(p)
		for h in 4:janelas.append(p+Vector3(0,29-h*5,7.1))
	for i in 26:
		oval(self,Vector3(-1100+i*90,-115,-1010),Vector3(480,rng.randf_range(340,540),230),"324057")
	agrupar_serra()
	serie(cidade,Vector3(14,60,14),"1e304a")
	serie(janelas,Vector3(9,.65,.2),luz)

func montar(na_cidade=false):
	integrado=na_cidade
	add_child(aviao)
	if not integrado:pista()
	var sol=DirectionalLight3D.new()
	sol.rotation_degrees=Vector3(-41,-32,0)
	sol.light_color=Color("ffe6c9")
	sol.light_energy=1.65
	if not integrado:add_child(sol)
	else:sol.free()
	local_env=Environment.new()
	local_env.background_mode=Environment.BG_SKY
	local_env.sky=Sky.new()
	local_env.sky.radiance_size=Sky.RADIANCE_SIZE_32
	local_env.sky.process_mode=Sky.PROCESS_MODE_INCREMENTAL
	var ceu=ProceduralSkyMaterial.new()
	ceu.sky_curve=.08
	ceu.sky_top_color=Color("13274b")
	ceu.sky_horizon_color=Color("eba278")
	ceu.ground_horizon_color=ceu.sky_horizon_color
	local_env.sky.sky_material=ceu
	local_env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	local_env.ambient_light_color=Color("a5bfe6")
	local_env.ambient_light_energy=.65
	local_env.tonemap_mode=Environment.TONE_MAPPER_FILMIC
	local_env.fog_enabled=true
	local_env.fog_density=.00085
	local_env.fog_light_color=Color("839cc3")
	var mancha=oval(self,Vector3(0,.019,0),Vector3(4,.016,17),"222837")
	mancha.name="Sombra"
	for o in [escada,porta,divisoria,rodas]:aviao.add_child(o)
	if ResourceLoader.exists(ARQUIVO):
		var recurso=load(ARQUIVO)
		if recurso is PackedScene:
			executivo=recurso.instantiate()
			acesso=executivo.find_child("PortaPrincipal",true,false)
			cockpit=executivo.find_child("PortaPiloto",true,false)
			if acesso!=null and cockpit!=null:
				aviao.add_child(executivo)
				executivo.rotation.y=-PI/2
				for malha in executivo.find_children("*","MeshInstance3D",true,false):
					if malha.name.begins_with("Exterior"):exterior.append(malha)
					if malha.name.begins_with("Cabine"):acabamentos.append(malha)
				montar_folha()
				for lado in [-1.,1.]:
					var lj=Label3D.new()
					lj.name="LJ_Esq" if lado<0 else "LJ_Dir"
					lj.text="LJ"
					lj.font_size=128
					lj.pixel_size=.0041
					lj.modulate=Color("112b44")
					lj.outline_size=4
					lj.outline_modulate=Color("d4ab73")
					lj.position=Vector3(lado*1.49,2.13,-4.32)
					lj.rotation.y=lado*PI/2.
					aviao.add_child(lj)
				acesso.rotation.x=2.2
				# Novo GLB Blender já tem corredor físico aberto; não deformar a malha.
				return
			executivo.free()
			executivo=null
	# Fuselagem aberta, seções transversais elípticas e vãos para janelas.
	var glass=SurfaceTool.new()
	glass.begin(Mesh.PRIMITIVE_TRIANGLES)
	var st=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var secoes=[[-8.6,.025,1.94],[-8.15,.48,1.98],[-7.2,.69,1.99],[-6.15,1.06,2.13],[-5.1,1.29,2.38],[-4,1.32,2.38],[-3,1.32,2.38],[4.3,1.32,2.38],[5.6,1.16,2.48],[7.5,.7,2.8],[9.6,.24,3.14],[10.15,.035,3.2]]
	for k in secoes.size()-1:
		for i in 48:
			if k==5 and i in range(17,32):continue
			var janela=(k==6 and (i in range(1,4) or i in range(20,23))) or (k in [2,3] and i in range(3,21))
			var superficie=glass if janela else st
			for off in [Vector2i(0,0),Vector2i(1,0),Vector2i(1,1),Vector2i(0,0),Vector2i(1,1),Vector2i(0,1)]:
				var s=secoes[k+off.x]
				var a=(i+off.y)*TAU/48.
				superficie.set_normal(Vector3(cos(a),sin(a),(secoes[k][1]-secoes[k+1][1])/(secoes[k+1][0]-secoes[k][0])).normalized())
				superficie.add_vertex(Vector3(cos(a)*s[1],s[2]+sin(a)*s[1],s[0]))
	var janelas=obj(aviao,glass.commit(),Vector3.ZERO,vidro)
	janelas.material_override=mat(vidro).duplicate()
	janelas.material_override.cull_mode=BaseMaterial3D.CULL_DISABLED
	janelas.material_override.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	janelas.material_override.albedo_color=Color(.023,.092,.16,.57)
	# O vidro é mais escuro visto da pista e translúcido por dentro.
	var filtro=ShaderMaterial.new()
	filtro.shader=Shader.new()
	filtro.shader.code="""shader_type spatial;
render_mode cull_disabled,unshaded,blend_mix;
void fragment(){
	float f=pow(1.0-abs(dot(NORMAL,VIEW)),2.0);
	ALBEDO=mix(vec3(0.009,0.03,0.066),vec3(.19,.33,.47),f);
	ALPHA=FRONT_FACING ? 0.82 : 0.17;
}"""
	janelas.material_override=filtro
	var casco=obj(aviao,st.commit(),Vector3.ZERO,branco)
	casco.material_override=mat(branco).duplicate()
	casco.material_override.cull_mode=BaseMaterial3D.CULL_DISABLED
	for lado in [-1,1]:
		for i in 9:
			bloco(aviao,Vector3(lado*1.245,2.79,-3+i*.91),Vector3(.13,.55,.485),branco)
		bloco(aviao,Vector3(lado*1.31,2.22,.65),Vector3(.035,.065,7.3),"213856")
		bloco(aviao,Vector3(lado*1.31,2.31,.65),Vector3(.032,.025,7.3),couro)
		bloco(aviao,Vector3(lado*.91,2.82,-5.35),Vector3(.065,.90,.09),branco).rotation.z=lado*.65
		var asa=bloco(aviao,Vector3(lado*4.8,1.53,1.85),Vector3(8.8,.16,1.67),branco)
		asa.rotation.y=-lado*.32
		asa.rotation.z=lado*.052
		bloco(aviao,Vector3(lado*9,2.15,3.24),Vector3(.09,.91,1.18),branco).rotation.z=-lado*.32
		oval(aviao,Vector3(lado*9,2.6,3.24),Vector3(.14,.11,.22),"ff4834" if lado<0 else "55ffbb")
		bloco(aviao,Vector3(lado*1.42,2.74,5.7),Vector3(1.42,.21,1.6),inox)
		tubo(aviao,Vector3(lado*1.99,2.85,5.77),.55,.71,2.86,branco)
		tubo(aviao,Vector3(lado*1.99,2.85,4.32),.72,.69,.16,inox)
		tubo(aviao,Vector3(lado*1.99,2.85,4.22),.6,.61,.05,painel)
		tubo(aviao,Vector3(lado*1.99,2.85,7.36),.39,.55,.45,painel)
		bloco(aviao,Vector3(lado*1.72,6.09,9.48),Vector3(3.6,.11,1.02),branco).rotation.y=-lado*.28
	bloco(aviao,Vector3(0,3.17,-6.03),Vector3(.048,.066,2.36),inox).rotation.x=-.43
	for lado in [-1,1]:
		bloco(aviao,Vector3(lado*.7,2.81,-5.97),Vector3(.044,.075,1.75),inox).rotation.x=-.42
		bloco(aviao,Vector3(lado*1.24,2.13,.62),Vector3(.065,.09,7.3),inox)
	bloco(aviao,Vector3(0,4.55,8.65),Vector3(.18,3.63,1.5),branco).rotation.x=.46
	for p in [Vector3(-1.86,.34,1.82),Vector3(1.86,.34,1.82),Vector3(0,.34,-6.34)]:
		bloco(rodas,p+Vector3.UP*.65,Vector3(.13,1.42,.13),inox)
		for lado in [-1,1]:
			var pneu=tubo(rodas,p+Vector3.RIGHT*lado*.14,.34,.34,.24,"12151d")
			pneu.rotation=Vector3(0,0,PI*.5)
			tubo(rodas,p+Vector3.RIGHT*lado*.27,.16,.16,.03,inox).rotation=pneu.rotation
	escada.position=Vector3(-1,1.39,-3.5)
	for i in 6:
		bloco(escada,Vector3(-.2-i*.31,-.13-i*.224,0),Vector3(.33,.11,.95),branco)
		bloco(escada,Vector3(-.35-i*.31,-.09-i*.224,0),Vector3(.02,.04,.82),luz)
	bloco(porta,Vector3(-1.19,2.36,-3.5),Vector3(.17,2.12,1.05),branco)
	bloco(divisoria,Vector3(0,2.41,-4.12),Vector3(1.96,2.07,.07),couro)
	bloco(aviao,Vector3(0,1.49,-.72),Vector3(1.93,.1,10.4),painel)

	for i in 3:
		bloco(escada,Vector3(-.36-i*.61,.24-i*.444,-.46),Vector3(.032,.91,.032),inox)
	bloco(escada,Vector3(-1,.22,-.46),Vector3(2.14,.047,.046),inox).rotation.z=.63
	for lado in [-1,1]:
		for i in 12:
			var a=TAU*i/12
			bloco(aviao,Vector3(lado*1.99+.32*cos(a),2.85+.32*sin(a),4.18),Vector3(.49,.038,.02),inox).rotation.z=a+.22
		oval(aviao,Vector3(lado*1.99,2.85,4.15),Vector3(.28,.28,.26),inox)
	agrupar(aviao)
	agrupar(rodas)
	agrupar(escada)

static func banco(i):
	return Vector3(0,1.55,-4.76) if i==0 else Vector3(-.64 if i%2 else .64,1.55,-2.16+floori((i-1)/2.)*1.63)

# O GLB original tem braço das poltronas a apenas 8,7 cm do eixo.
# Remapear somente as duas superfícies dos assentos de passageiros.
# Não recria texturas, cockpit, portas, pista ou iluminação.
func alargar_corredor():
	for malha in executivo.find_children("*","MeshInstance3D",true,false):
		if not str(malha.name) in ["Cabine__PBR_Couro_bege","Cabine__PBR_Painel_grafite"]:continue
		if not malha.mesh is ArrayMesh:continue
		var origem=malha.mesh
		var novo=ArrayMesh.new()
		var t=aviao.global_transform.affine_inverse()*malha.global_transform
		var inv=t.affine_inverse()
		for i in origem.get_surface_count():
			var a=origem.surface_get_arrays(i)
			var vertices:PackedVector3Array=a[Mesh.ARRAY_VERTEX]
			var normais:PackedVector3Array=a[Mesh.ARRAY_NORMAL] if a[Mesh.ARRAY_NORMAL]!=null else PackedVector3Array()
			var tangentes:PackedFloat32Array=a[Mesh.ARRAY_TANGENT] if a[Mesh.ARRAY_TANGENT]!=null else PackedFloat32Array()
			for v in vertices.size():
				var pos=t*vertices[v]
				if pos.z< -3.7 or pos.z>2.65 or absf(pos.x)<.055:continue
				var escala=.77
				pos.x=signf(pos.x)*(.27+(absf(pos.x)-.087)*escala)
				vertices[v]=inv*pos
				if v<normais.size():
					var norm=t.basis*normais[v]
					norm.x/=escala
					normais[v]=(inv.basis*norm).normalized()
				if tangentes.size()>4*v+3:
					var tg=t.basis*Vector3(tangentes[4*v],tangentes[4*v+1],tangentes[4*v+2])
					tg.x*=escala
					tg=(inv.basis*tg).normalized()
					tangentes[4*v]=tg.x;tangentes[4*v+1]=tg.y;tangentes[4*v+2]=tg.z
			a[Mesh.ARRAY_VERTEX]=vertices
			if not normais.is_empty():a[Mesh.ARRAY_NORMAL]=normais
			if not tangentes.is_empty():a[Mesh.ARRAY_TANGENT]=tangentes
			novo.add_surface_from_arrays(origem.surface_get_primitive_type(i),a)
			novo.surface_set_material(i,origem.surface_get_material(i))
		malha.mesh=novo

func corredor(indice):
	var z=preload("res://jato_rota.gd").CORREDOR[indice]
	return Vector3(0,1.26,z*1.20) if executivo!=null else Vector3(0,1.55,z+1.13)

func lugar(i):
	if executivo==null:return banco(i)
	var marcador=executivo.find_child("Piloto" if i==0 else "Passageiro_%d"%i,true,false)
	if is_instance_valid(marcador):
		var p=aviao.to_local(marcador.global_position)
		p.y-=.10 # origem no nível do piso, não no centro da poltrona
		return p
	return Vector3(-.545,1.21,-6.552) if i==0 else Vector3(-.75 if i%2 else .75,1.21,(-2.9+floori((i-1)/2.)*1.65)*1.2)

func cabine():
	if executivo!=null:return
	if is_instance_valid(interior):return
	interior=Node3D.new()
	aviao.add_child(interior)
	for i in 9:
		var p=banco(i)
		bloco(interior,p+Vector3.UP*.23,Vector3(.59,.42,.59),painel)
		oval(interior,p+Vector3.UP*.46,Vector3(.73,.24,.76),couro)
		oval(interior,p+Vector3(0,.91,.31),Vector3(.73,1.18,.32),couro)
		oval(interior,p+Vector3(0,1.39,.36),Vector3(.52,.31,.25),couro)
		for lado in [-1,1]:bloco(interior,p+Vector3(lado*.34,.71,.03),Vector3(.064,.12,.6),inox)
	for lado in [-1,1]:
		bloco(interior,Vector3(lado*.55,3.48,0),Vector3(.055,.04,8),luz)
	bloco(interior,Vector3(0,2.16,-6.11),Vector3(1.92,.6,.5),painel)
	for i in 3:
		bloco(interior,Vector3((i-1)*.53,2.28,-5.847),Vector3(.46,.29,.02),vidro)
		for j in 5:bloco(interior,Vector3((i-1)*.53,2.20+j*.04,-5.83),Vector3(.11+.06*j,.013,.01),azul if j%2 else "55ffbb")
	bloco(interior,Vector3(0,2.16,-5.49),Vector3(.47,.052,.065),inox)
	for i in 2:bloco(interior,Vector3(i*.43-.215,2.21,-5.49),Vector3(.055,.2,.09),painel)

	bloco(interior,Vector3(0,2.54,-6.36),Vector3(1.92,.045,1.07),painel).rotation.x=.12
	for lado in [-1,1]:
		bloco(interior,Vector3(lado*.74,2.43,-5.91),Vector3(.24,.085,.14),inox)
		for i in 6:
			bloco(interior,Vector3(lado*(.15+.105*i),2.1,-5.81),Vector3(.055,.053,.07),luz if i%2 else inox)
		for i in 4:
			var pol=banco(1+2*i if lado==-1 else 2+2*i)
			bloco(interior,pol+Vector3(0,.86,.4),Vector3(.56,.77,.1),"614532")
	bloco(interior,Vector3(0,1.55,.32),Vector3(.47,.018,7.3),"503e39")
	agrupar(interior)

# Bake static meshes once per material. Moving assemblies remain independent.
func agrupar(raiz):
	var grupos={}
	for o in raiz.get_children():
		if not o is MeshInstance3D:continue
		var m=o.material_override
		if not grupos.has(m):grupos[m]=[]
		grupos[m].append(o)
	for m in grupos:
		if grupos[m].size()<3:continue
		var st=SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for o in grupos[m]:
			st.append_from(o.mesh,0,o.transform)
			o.free()
		var lote=MeshInstance3D.new()
		lote.mesh=st.commit()
		lote.material_override=m
		raiz.add_child(lote)

func animar(s,dt):
	if executivo!=null:
		acesso.rotation.x=move_toward(acesso.rotation.x,0. if s.porta else 2.2,dt*2.3)
		cockpit.rotation.y=move_toward(cockpit.rotation.y,0. if s.cabine else -1.30,dt*2.)
		if s.fase!=0:
			acesso.rotation.x=0.
			cockpit.rotation.y=0.
		atualizar_folha(s)
	var k=move_toward(escada.rotation.z, -1.49 if s.porta else 0.,dt*1.6)
	if s.fase!=0:k=-1.49
	escada.rotation.z=k
	escada.visible=k> -1.46
	porta.visible=not escada.visible
	divisoria.visible=s.cabine
	rodas.visible=s.altura<8. if not integrado else s.get("voo",{}).get("trem",true)
	if integrado:
		aviao.transform=V.transformacao(s)
		$Sombra.position=Vector3(aviao.position.x,.019,aviao.position.z)
	else:
		aviao.position=Vector3(s.x,s.altura,-s.z)
		aviao.rotation.x=minf(.21,s.altura*.06)
		$Sombra.position=Vector3(s.x,.019,-s.z)
	$Sombra.visible=s.altura<5.

var escada_glb=[]
var folha_curva:MeshInstance3D
var manutencao:Node3D
var chave_motor:Node3D

func montar_folha():
	# Bordas da abertura no GLB em coordenadas locais do avião.
	var contorno=[Vector2(1.2844,1.0387),Vector2(1.380,1.136),Vector2(1.485,1.221),Vector2(1.596,1.295),Vector2(1.713,1.357),Vector2(1.836,1.406),Vector2(1.961,1.441),Vector2(2.090,1.462),Vector2(2.219,1.469),Vector2(2.349,1.462),Vector2(2.477,1.441),Vector2(2.603,1.406),Vector2(2.726,1.357),Vector2(2.843,1.295),Vector2(2.9542,1.2214),Vector2(3.0585,1.1356)]
	for filho in acesso.get_children():
		if filho.name in ["PortaPrincipal_chapa","PortaPrincipal_forro"]:filho.hide()
		else:escada_glb.append(filho)
	var st=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(contorno.size()-1):
		for k in [0,1,2,2,1,3]:
			var q=contorno[i+(k%2)]
			var frente=k<2
			var x=q.y*(.99114 if frente else 1.)
			var p=Vector3(-x-.003,q.x,-6.302 if frente else -4.798)
			st.set_normal(acesso.global_basis.inverse()*aviao.global_basis*Vector3(-x,(q.x-2.219)*1.23,0).normalized())
			st.add_vertex(acesso.to_local(aviao.to_global(p)))
	folha_curva=obj(acesso,st.commit(),Vector3.ZERO,branco)
	folha_curva.name="PortaCurva"
	var pintura=executivo.find_child("Exterior__PBR_Pintura_perolada",true,false).get_active_material(0).duplicate()
	pintura.albedo_color=Color("d4dae1")
	pintura.roughness=.32
	pintura.cull_mode=BaseMaterial3D.CULL_DISABLED
	folha_curva.material_override=pintura
	var detalhe=SurfaceTool.new()
	detalhe.begin(Mesh.PRIMITIVE_TRIANGLES)
	for bordas in [[Vector2(2.289,1.490),Vector2(2.320,1.488)],[Vector2(2.367,1.481),Vector2(2.459,1.466)]]:
		for k in [0,1,2,2,1,3]:
			var q=bordas[k%2]
			var p=Vector3(-q.y+(.013 if k<2 else 0.),q.x,-6.3 if k<2 else -4.8)
			detalhe.set_normal(acesso.global_basis.inverse()*aviao.global_basis*Vector3(-1,(q.x-2.219)*.85,0).normalized())
			detalhe.add_vertex(acesso.to_local(aviao.to_global(p)))
	var faixa=obj(acesso,detalhe.commit(),Vector3.ZERO,branco)
	faixa.material_override=executivo.find_child("Exterior__PBR_Faixa_Champagne",true,false).get_active_material(0)
	# Tampa de manutenção e chave no suporte inferior da turbina esquerda.
	manutencao=Node3D.new()
	aviao.add_child(manutencao)
	manutencao.position=Vector3(-2.53,1.49,5.55)
	manutencao.hide()
	bloco(manutencao,Vector3(.12,.26,0),Vector3(.24,.82,.46),"424d58")
	bloco(manutencao,Vector3(-.015,0,0),Vector3(.05,.28,.39),"17212b")
	for z in [-.11,.11]:
		tubo(manutencao,Vector3(-.065,0,z),.05,.05,.075,inox).rotation.z=PI/2
	chave_motor=Node3D.new()
	manutencao.add_child(chave_motor)
	chave_motor.position=Vector3(-.115,0,.11)
	bloco(chave_motor,Vector3(0,-.11,0),Vector3(.033,.24,.034),inox)
	bloco(chave_motor,Vector3(0,-.225,0),Vector3(.044,.12,.048),"df892c")

func atualizar_folha(s):
	if not is_instance_valid(folha_curva):return
	for filho in escada_glb:filho.visible=acesso.rotation.x>.38
	manutencao.visible=s.get("tecnico",0)!=0 and s.get("etapa",0)==0 and s.fase==0
	if manutencao.visible:chave_motor.rotation.x=.78*sin((3.-s.resta)*TAU*1.6)
