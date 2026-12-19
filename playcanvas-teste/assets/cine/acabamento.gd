extends RefCounted
const ASSENTO=preload("res://cine/Poltrona.glb")
const FRENTE=preload("res://cine/Marquise.glb")

static func instalar(c):
 var frente=FRENTE.instantiate()
 c.add_child(frente)
 frente.position=Vector3(14.6,3.65,5.21)
 var original=ASSENTO.instantiate()
 var malha=original.find_children("*","MeshInstance3D",true,false)[0].mesh.duplicate()
 original.free()
 var tecido=ShaderMaterial.new()
 tecido.shader=preload("res://cine/veludo.gdshader")
 tecido.set_shader_parameter("tecido",preload("res://tecidos/denim_fabric_03_Diffuse.jpg"))
 tecido.set_shader_parameter("normal_fibra",preload("res://tecidos/denim_fabric_03_nor_gl.jpg"))
 tecido.set_shader_parameter("arm",preload("res://tecidos/denim_fabric_03_arm.jpg"))
 for i in malha.get_surface_count():
  if malha.surface_get_material(i).resource_name=="Veludo":malha.surface_set_material(i,tecido)
 for sala in 2:
  var assentos=[]
  for fila in 5:
   for a in range(-3,4):
    assentos.append(Transform3D(Basis.IDENTITY,Vector3(14.+sala*10.+a*.59,.045,26.+fila*2.)))
  var grupo=c.lote_vegetal(malha,assentos,18.)
  grupo.name="Poltronas%d"%(sala+1)
  grupo.layers=2
  grupo.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  # Arandelas laterais e luz indireta dos corredores.
  for lado in [-1,1]:
   var x=14.5+sala*10+lado*4.44
   c.poste(Vector3(x,2.94,28.6),"ff9a58",5.35,1.38)
   for z in [24.5,28.5,32.5]:
    c.bloco(Vector3(x,.125,z),Vector3(.16,.045,.59),"f09a44",true)
  var carpete=MeshInstance3D.new()
  carpete.mesh=PlaneMesh.new()
  carpete.mesh.size=Vector2(9.48,15.5)
  carpete.position=Vector3(14.5+sala*10,.068,27.66)
  carpete.layers=2
  carpete.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  carpete.visibility_range_end=20.
  var piso=ShaderMaterial.new()
  piso.shader=preload("res://cine/carpete.gdshader")
  piso.set_shader_parameter("normal_fibra",preload("res://tecidos/denim_fabric_03_nor_gl.jpg"))
  piso.set_shader_parameter("arm",preload("res://tecidos/denim_fabric_03_arm.jpg"))
  carpete.material_override=piso
  c.add_child(carpete)
 # Letreiro de dupla face, visível também pela avenida lateral.
 var centro=Vector3(8.06,11.3,5.82)
 c.bloco(centro,Vector3(.36,12.8,1.22),"311b18")
 for lado in [-1,1]:
  for faixa in [-1,1]:
   c.bloco(centro+Vector3(.19*lado,0,.58*faixa),Vector3(.072,12.85,.075),"ba874c")
   c.bloco(centro+Vector3(.23*lado,0,.515*faixa),Vector3(.035,12.54,.025),"ffc265",true)
   c.bloco(centro+Vector3(.19*lado,6.31*faixa,0.),Vector3(.085,.121,1.25),"ce9849")
  var letreiro=c.placa("C\nI\nN\nE\n\nB\nR\nA\nS\nI\nL",centro+Vector3(.222*lado,0,0),lado*PI/2,"ffcd7f",.016)
  letreiro.outline_size=2
  letreiro.visibility_range_end=55
 for h in [5.25,10.7,17.16]:
  c.bloco(Vector3(8.28,h,6.48),Vector3(.62,.14,.73),"755339")
 for x in [9.3,14.6,19.95]:
  var foco=SpotLight3D.new()
  foco.position=Vector3(x,4.15,5.49)
  foco.rotation.x=1.73
  foco.spot_range=12.
  foco.spot_angle=24.
  foco.light_color=Color("ffbd72")
  foco.light_energy=4.9
  foco.distance_fade_enabled=true
  foco.distance_fade_begin=20.
  foco.distance_fade_length=9.
  c.add_child(foco)
