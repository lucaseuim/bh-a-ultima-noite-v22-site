extends RefCounted
# Visibilidade de desenho não depende da ativação da simulação. A borda
# renderizada deve estar presente antes que entre no alcance ótico, também
# com a câmera externa de veículos e com a câmera remota do QG.
const DISTANCIA_MOVEL=108.0
const MARGEM_CAMERA=12.0
static func distancia_z(z:float,inicio:float,fim:float)->float:
	return maxf(0.,maxf(inicio-z,z-fim))

static func visivel(inicio:float,fim:float,z_camera:float,z_jogador:float,alcance:float,z_cftv:float=INF)->bool:
	var limite=alcance+MARGEM_CAMERA
	return minf(distancia_z(z_camera,inicio,fim),distancia_z(z_jogador,inicio,fim))<=limite or distancia_z(z_cftv,inicio,fim)<=limite

static func bairro_visivel(b:Node3D,z_camera:float,z_jogador:float,alcance:float,z_cftv:float=INF)->bool:
	var z=b.position.z
	# O piso da Pampulha vai de -62 a +100 (inclui Mineirão); a
	# Sapucaí, quando montada em desenvolvimento, pode ir de -53 a +53.
	return visivel(z-62. if z>0. else z-56.,z+100. if z>0. else z+56.,z_camera,z_jogador,alcance,z_cftv)

static func atualizar(n,z_jogador:float,z_cftv:float=INF):
	var z_camera=n.cam.global_position.z
	var alcance=n.cam.far
	n.cidade.visible=visivel(-60.,60.,z_camera,z_jogador,alcance,z_cftv)
	for b in n.bairros:
		b.visible=bairro_visivel(b,z_camera,z_jogador,alcance,z_cftv)
