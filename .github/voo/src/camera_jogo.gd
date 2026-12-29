extends "res://visao.gd"
# Entrada lógica estável entre as perspectivas; a 2P exibe o rosto sem inverter a locomoção.
var economico = false
var online = false
var janela = 0.0
var quadros = 0
var janelas_lentas = 0
var reduzido = false
var janelas_rapidas = 0
var ultimo_quadro_us = 0
var atrasos_seguidos = 0
var teto_resolucao = 1.0
var piso_resolucao = .75
var orcamento_online = false
var mobile_web = false
var teto_dispositivo=1.
var leituras_leves=0
var pressao_gpu = false
var proxima_pressao_ms = 0
const LIMITE_GPU_BYTES = 330 * 1024 * 1024
var detalhe_estavel = false
var espelho_web := false
var janelas_espelho := 0
var desktop_web := false

func medir_espelho(fps: float, memoria: int):
 # O jogo limita a Web a 30 FPS. Exigir quatro janelas de dois segundos
 # perto do teto, com histerese para não alternar durante a caminhada.
 if not desktop_web or mobile_web or reduzido or pressao_gpu or memoria <= 0 or memoria >= 512 * 1024 * 1024 or fps < 26.5:
  espelho_web = false
  janelas_espelho = 0
  return
 if espelho_web: return
 janelas_espelho = janelas_espelho + 1 if fps >= 29.0 else 0
 espelho_web = janelas_espelho >= 4

func feixes(n, ligado: bool):
 if not "cidade" in n or not is_instance_valid(n.cidade) or not "luzes_bh" in n.cidade: return
 n.cidade.luzes_bh.dispersao(ligado)
 for bairro in n.bairros: bairro.luzes_bh.dispersao(ligado)

func detalhe_online(n,habilitar:bool):
 if not online or not economico or n.economia_web:return
 if detalhe_estavel==habilitar:return
 detalhe_estavel=habilitar
 var tela=n.get_viewport()
 tela.mesh_lod_threshold=1.25 if habilitar else 1.6
 tela.texture_mipmap_bias=-.40 if habilitar or mobile_web else -.25

# Orçamento do framebuffer, não da textura/malha. Nunca aumenta o
# número de pixels além do teto do aparelho durante uma partida.
static func teto_pixels(dim:Vector2i,ios:bool,retomada:bool)->float:
 var limite=240000. if ios and retomada else (660000. if ios else (300000. if retomada else 690000.))
 return clampf(sqrt(limite/maxf(1.,float(dim.x)*float(dim.y))),.62,1.)

func aplicar(n, q=2):
 super.aplicar(n,q)
 espelho_web=false
 janelas_espelho=0
 desktop_web=false
 detalhe_estavel=false
 atrasos_seguidos=0
 janela=0.
 ultimo_quadro_us=Time.get_ticks_usec()
 quadros=0
 janelas_rapidas=0
 janelas_lentas=0
 janelas_criticas=0
 reavaliar_escala_apos=0
 online="rede" in n and n.rede
 economico=OS.has_feature("web") or OS.has_feature("mobile")
 teto_resolucao=1.
 piso_resolucao=.75
 orcamento_online=false
 mobile_web=false
 pressao_gpu=false
 leituras_leves=0
 proxima_pressao_ms=0
 if OS.has_feature("web"):
  var mobile=bool(JavaScriptBridge.eval("/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)",true))
  desktop_web=not mobile and not n.economia_web and not bool(JavaScriptBridge.eval("navigator.maxTouchPoints > 0 || !!window.bhRetornoContexto?.()",true))
  if mobile:
   var ios=bool(JavaScriptBridge.eval("/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)",true))
   var retomada=bool(JavaScriptBridge.eval("!!window.bhRetornoContexto?.()",true))
   mobile_web=true
   orcamento_online=online
   piso_resolucao=.62 if retomada or n.economia_web else .85
   var dim=n.get_viewport().size
   var pixels=JavaScriptBridge.eval("(()=>{const c=document.querySelector('canvas');return c?c.width*c.height:0})()",true)
   if (pixels is int or pixels is float) and float(pixels)>0.:
    dim=Vector2i(maxi(1,roundi(float(pixels))),1)
   teto_resolucao=teto_pixels(dim,ios,retomada)
   piso_resolucao=minf(piso_resolucao,teto_resolucao)
 teto_dispositivo=teto_resolucao
 inicial=true
 feixes(n,not reduzido and not n.economia_web)
 if economico:
  n.leve=true
  resolucao=1.0
  if OS.has_feature("web"):
   var inicio=JavaScriptBridge.eval("window.bhEscalaCena || 1",true)
   if inicio is float or inicio is int: resolucao=clampf(float(inicio),piso_resolucao,teto_resolucao)
  n.get_viewport().scaling_3d_scale=resolucao
  n.cam.far=preload("res://visibilidade_regioes.gd").DISTANCIA_MOVEL
  n.get_viewport().mesh_lod_threshold=1.6
  n.get_viewport().texture_mipmap_bias=-.40 if mobile_web and not n.economia_web else -.25
  n.get_viewport().msaa_3d=Viewport.MSAA_DISABLED
  n.cidade.reflexo.definir(false)
  for bairro in n.bairros: bairro.reflexo.definir(false)
  n.chuva.amount=115
  n.lente.material.set_shader_parameter("qualidade",1)
  n.graf.text="Gráficos • Fluidez móvel"
  if n.economia_web:
   resolucao=minf(.75,teto_resolucao)
   n.get_viewport().scaling_3d_scale=resolucao
  if n.economia_web or reduzido: reduzir(n)

# Orçamento também no solo Web móvel. Evita realocar continuamente.
func verificar_pressao_gpu(n,agora_ms=-1,bytes=-1):
 if not mobile_web:return false
 if agora_ms<0:agora_ms=Time.get_ticks_msec()
 if agora_ms<proxima_pressao_ms:return pressao_gpu
 proxima_pressao_ms=agora_ms+1000
 var medido=int(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)) if bytes<0 else int(bytes)
 # Só liberar o teto após leituras válidas com folga. O FPS ainda controla cada subida.
 if pressao_gpu:
  leituras_leves=leituras_leves+1 if medido>0 and medido<=285*1024*1024 else 0
  if leituras_leves<8:return true
  pressao_gpu=false
  leituras_leves=0
  teto_resolucao=teto_dispositivo
  janelas_rapidas=0
  return false
 if medido<LIMITE_GPU_BYTES:return false
 pressao_gpu=true
 teto_resolucao=minf(teto_resolucao,.68 if piso_resolucao<=.62 else .89)
 reduzir(n)
 if resolucao>teto_resolucao:
  resolucao=teto_resolucao
  n.get_viewport().scaling_3d_scale=resolucao
 return true

func reduzir(n):
 espelho_web=false
 janelas_espelho=0
 feixes(n,false)
 detalhe_online(n,false)
 reduzido=true
 # Conserve o horizonte enquanto reduz resolução, LOD e efeitos.
 n.cam.far=preload("res://visibilidade_regioes.gd").DISTANCIA_MOVEL
 n.get_viewport().mesh_lod_threshold=1.45
 n.chuva.amount=70
 n.lente.material.set_shader_parameter("qualidade",0)
 n.graf.text="Gráficos • Fluidez adaptativa"

# Resolução muda de um degrau por vez. Efeitos caros são reduzidos
# primeiro; uma travada isolada de missão não deve borrar todo o jogo.
const ESCALAS=[1.0,.94,.88,.82,.75,.68,.62]
const INTERVALO_AJUSTE_US=4000000
var reavaliar_escala_apos=0
var janelas_criticas=0
var proximo_log_trava_us=0

func ajustar_escala(n,descendo):
 var destino=resolucao
 if descendo:
  for escala in ESCALAS:
   if escala<resolucao-.015 and escala>=piso_resolucao:
    destino=escala
    break
 else:
  for i in range(ESCALAS.size()-1,-1,-1):
   if ESCALAS[i]>resolucao+.015:
    destino=minf(ESCALAS[i],teto_resolucao)
    break
 if is_equal_approx(destino,resolucao):return false
 resolucao=destino
 n.get_viewport().scaling_3d_scale=resolucao
 return true

func recuperar_efeitos(n):
 feixes(n,true)
 reduzido=false
 n.cam.far=preload("res://visibilidade_regioes.gd").DISTANCIA_MOVEL
 n.get_viewport().mesh_lod_threshold=1.6
 n.chuva.amount=115
 n.lente.material.set_shader_parameter("qualidade",1)
 n.graf.text="Gráficos • Fluidez móvel"

func medir(n,_dt,agora_us=-1):
 if not economico:return
 verificar_pressao_gpu(n)
 if n.economia_web:return
 var agora=Time.get_ticks_usec() if agora_us<0 else agora_us
 if ultimo_quadro_us<=0:
  ultimo_quadro_us=agora
  return
 var intervalo_us=agora-ultimo_quadro_us
 ultimo_quadro_us=agora
 # A mudança real de aba já reinicia o relógio em _atualizar_aba.
 # Um intervalo >1 segundo com a aba visível é congelamento, não ausência.
 if intervalo_us<=0 or n.audio_aba_oculta or n.aba_oculta:
  espelho_web=false
  janelas_espelho=0
  janela=0.
  quadros=0
  atrasos_seguidos=0
  janelas_lentas=0
  janelas_criticas=0
  janelas_rapidas=0
  return
 if intervalo_us>1000000:
  espelho_web=false
  janelas_espelho=0
  if not reduzido:
   reduzir(n)
   reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  elif agora>=reavaliar_escala_apos:
   if ajustar_escala(n,true):reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  janela=0.
  quadros=0
  atrasos_seguidos=0
  janelas_lentas=0
  janelas_criticas=0
  janelas_rapidas=0
  if agora>=proximo_log_trava_us:
   proximo_log_trava_us=agora+5000000
   print("BH_TRAVA_VISIVEL_MS ", intervalo_us/1000.0)
  return
 atrasos_seguidos=atrasos_seguidos+1 if intervalo_us>250000 else 0
 if atrasos_seguidos>=2 and not reduzido:
  reduzir(n)
  reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  janelas_rapidas=0
  janelas_lentas=0
  janelas_criticas=0
  janela=0.
  quadros=0
  return
 janela+=float(intervalo_us)/1000000.0
 quadros+=1
 if janela<2.:return
 var fps=float(quadros)/janela
 if desktop_web:
  medir_espelho(fps,int(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)))
 janela=0.
 quadros=0
 janelas_lentas=janelas_lentas+1 if fps<23. else 0
 janelas_criticas=janelas_criticas+1 if fps<18. else 0
 janelas_rapidas=janelas_rapidas+1 if fps>=(26. if mobile_web and resolucao<teto_resolucao else (27. if online else 28.)) else 0
 # Retirar o detalhe extra cedo, antes de mexer em resolução ou efeitos.
 if detalhe_estavel and fps<25.:
  detalhe_online(n,false)
  janelas_rapidas=0
 # Duas janelas abaixo do alvo, ou uma crítica, desativam halo e reduzem
 # chuva/LOD primeiramente. A textura e a resolução não mudam nesse passo.
 if not reduzido and (janelas_lentas>=2 or janelas_criticas>=1):
  reduzir(n)
  reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  janelas_lentas=0
  janelas_criticas=0
  janelas_rapidas=0
  return
 if agora<reavaliar_escala_apos:return
 # Se o custo continuar alto após reduzir efeitos, descer apenas um
 # degrau. 0,75 é a reserva de emergência, não a resposta padrão.
 if reduzido and (janelas_criticas>=2 or janelas_lentas>=4):
  if ajustar_escala(n,true):reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  janelas_lentas=0
  janelas_criticas=0
  janelas_rapidas=0
 elif janelas_rapidas>=4:
  janelas_rapidas=0
  janelas_lentas=0
  janelas_criticas=0
  # Restaurar nitidez antes de restaurar halo/chuva, sem oscilação.
  if ajustar_escala(n,false):
   reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US
  elif reduzido and not pressao_gpu:
   recuperar_efeitos(n)
   reavaliar_escala_apos=agora+INTERVALO_AJUSTE_US

  elif not reduzido and online:
   detalhe_online(n,true)

func yaw_camera(n):
 return wrapf(n.yaw,-PI,PI)

func direcao_mundo(n,d):
 # Frente/atrás do joystick não invertem quando a câmera frontal acompanha
 # o corpo. Usar o yaw visual da 2P aqui criava um laço câmera→corpo→câmera.
 return d.rotated(-yaw_camera(n))

static func nome_perspectiva(modo):
 return ["1ª pessoa • olhos","2ª pessoa • frontal","3ª pessoa • atrás"][clampi(int(modo),1,3)-1]

# Cada perspectiva tem um braço próprio. O yaw lógico (joystick) não é
# realimentado pelo yaw visual; evita inverter controles ao olhar o rosto.
const DIST_FRONTAL=1.48
const DIST_TRASEIRA=1.94
const DIST_MINIMA=.66
var modo_anterior=0
var radial_frontal=0.
var radial_traseira=0.
var desvio_camera=0.
var transporte_anterior=""
var braco_veiculo=0.
var radial_veiculo=0.
var centro_veiculo_anterior=Vector3.ZERO

func ponto_camera_livre(n,a,_salas,eu,nautico=false):
 if not a.is_finite():return false
 var xy=Vector2(a.x,a.z)
 if n.j.mapa==0:xy=preload("res://interiores_investigacao.gd").da_cena(xy,eu.p)
 if nautico and (n.j.mapa==1 or n.j.unido):
  # Os retângulos do lago são sólidos para pedestres, não para uma câmera
  # aérea. A exceção é estritamente entre as margens e acima da água.
  var z=xy.y-(114. if n.j.unido else 0.)
  if absf(z)<51.5 and xy.x>=n.j.oeste(z)+4.7 and xy.x<=n.j.margem(z)-.13 and a.y>.45:return true
 var piso=n.j.altura(xy,eu.andar_cine)
 if a.y<piso+.12:return false
 # Nos andares e nas salas virtuais não atravesse o teto para pular
 # entre pavimentos. Paredes e folhas fechadas conservam colisão.
 if (eu.andar_cine>0 or (n.j.mapa==0 and xy.x< -85.)) and a.y>piso+2.88:return false
 return n.j.livre(xy,false,eu.andar_cine) and not n.j.Via.obstaculo(n.j,xy,a.y)

func limite_braco(n,p,dir,limite,salas,eu,nautico=false):
 # Varre toda a linha de visão. Recuo encurta antes do impacto; margens
 # no ponto final mantêm o plano próximo longe do canto de uma parede.
 if limite<=.001:return 0.
 var quantidade=maxi(1,ceili(limite/.12))
 var seguro=0.0
 for i in range(1,quantidade+1):
  var d=limite*i/quantidade
  if not ponto_camera_livre(n,p+dir*d,salas,eu,nautico):break
  seguro=d
 var lado=Vector3(-dir.z,0.,dir.x).normalized()*.09
 while seguro>0.:
  var centro=p+dir*seguro
  if ponto_camera_livre(n,centro+lado,salas,eu,nautico) and ponto_camera_livre(n,centro-lado,salas,eu,nautico):break
  seguro=maxf(0.,seguro-.12)
 return maxf(0.,seguro-.055) if seguro<limite else seguro

# Próximo ao tórax, uma câmera de ombro/rosto ainda mostra o avatar.
# Oculta-o somente quando realmente dentro da malha (fallback nos olhos).
func camera_perto_corpo(camera_pos:Vector3, pe:Vector3) -> bool:
 var d=camera_pos-pe
 return d.y>-.15 and d.y<2.1 and Vector2(d.x,d.z).length_squared()<.31

func destino_seguro(n,eu,pe,centro,deslocamento,dt):
 var limite=deslocamento.length()
 if limite<=.001:return Vector3.INF
 var dir=deslocamento.normalized()
 var livre=limite_braco(n,centro,dir,limite,true,eu)
 # Em passagens apertadas, conserva o lado escolhido. Só troca quando
 # outro ângulo realmente oferece espaço; não alterna a cada quadro.
 var preferido=livre
 var escolhido=0.
 var espaco_anterior=-1.
 if desvio_camera!=0. and preferido<minf(limite-.05,1.06):
  escolhido=desvio_camera
  livre=limite_braco(n,centro,dir.rotated(Vector3.UP,escolhido),limite,true,eu)
  espaco_anterior=livre
 if livre<.91:
  for a in [-.32,.32,-.62,.62,-.95,.95]:
   if livre+.14>=limite:break
   var espaco=espaco_anterior if a==desvio_camera and espaco_anterior>=0. else limite_braco(n,centro,dir.rotated(Vector3.UP,a),limite,true,eu)
   if espaco>livre+.14:
    escolhido=a
    livre=espaco
 # Alívio gradual do desvio ao sair da esquina, testando cada nova direção.
 var suave=move_toward(desvio_camera,escolhido,dt*3.5)
 var dir_suave=dir.rotated(Vector3.UP,suave)
 # Reutilize a varredura central quando o desvio for exatamente zero.
 var livre_suave=preferido if suave==0. else livre if suave==escolhido else limite_braco(n,centro,dir_suave,limite,true,eu)
 if livre_suave>=DIST_MINIMA:
  desvio_camera=suave
  dir=dir_suave
  livre=livre_suave
 else:
  desvio_camera=escolhido
  dir=dir.rotated(Vector3.UP,escolhido)
 if livre<DIST_MINIMA:
  braco=livre
  return Vector3.INF
 # Braço reduz instantaneamente para não cortar parede; expansão amortecida,
 # sem interpolar a posição através da geometria ou através do personagem.
 braco=minf(livre,maxf(DIST_MINIMA,lerpf(braco,livre,1.-exp(-dt*7.))))
 var posicao=centro+dir*braco
 if not ponto_camera_livre(n,posicao,true,eu) or camera_perto_corpo(posicao,pe):return Vector3.INF
 return posicao

# Somente apresentação: a mira do HUD não pode ficar sobre a própria
# silhueta na câmera traseira. Fallback nos olhos em corredor estreito.
func mira_cobre_avatar(cam:Camera3D,pe:Vector3,agachado:bool)->bool:
 var centro=cam.to_local(pe+Vector3.UP*(.76 if agachado else 1.08))
 return centro.z<-.05 and absf(centro.x)<.39 and absf(centro.y)<(.66 if agachado else .94)

func passo(n,eu,dt):
 var cam=n.cam
 var corpo=n.atores[n.local_id][0]
 var pe=corpo.position
 var modo=int(n.perspectiva)
 dt=clampf(dt,.001,.08)
 var mergulhando=preload("res://onda_evento.gd").mergulhando(n.j,eu)
 var olhos=pe+Vector3.UP*(1.1 if eu.baixo else 1.65)
 if mergulhando:
  olhos=n.pos(eu.p)+Vector3.UP*(n.j.altura(eu.p,0)+.46)
  pe=n.pos(eu.p)+Vector3.UP*.12
 if modo==1 or eu.elevador>0.:
  cam.position=olhos
  cam.rotation=Vector3(n.inclinacao,yaw_camera(n),0.)
  cam.fov=campo-6. if modo==1 and preload("res://emissor_tatico.gd").camera_ativa(n,eu) else campo+4.
  foco=olhos
  inicial=true
  modo_anterior=modo
  transporte_anterior=""
  return
 var frontal=modo==2
 var mira_tatica=not frontal and preload("res://emissor_tatico.gd").camera_ativa(n,eu)
 var centro=pe+Vector3.UP*(.36 if mergulhando else ((.79 if eu.baixo else 1.24) if frontal else (.84 if eu.baixo else 1.22)))
 var reinicio=inicial or modo_anterior!=modo or foco.distance_to(centro)>3.
 if reinicio:
  foco=centro
  arrancada=0.
  desvio_camera=0.
  inicial=false
  modo_anterior=modo
  transporte_anterior=""
 else:
  foco.y=lerpf(foco.y,centro.y,1.-exp(-dt*15.))
  foco.x=centro.x
  foco.z=centro.z
 arrancada=lerpf(arrancada,smoothstep(3.7,5.4,eu.vel),1.-exp(-dt*4.))
 var deslocamento:Vector3
 var fov_alvo:float
 if frontal:
  # +Z é a frente real do rig. O seno é contínuo ao cruzar ±PI,
  # diferente do clamp do ângulo embrulhado que saltava de lado.
  var frente=corpo.rotation.y
  var radial=frente+.26*sin(yaw_camera(n)+PI-frente)
  radial_frontal=radial if reinicio else rotate_toward(radial_frontal,radial,dt*7.0)
  var pitch=clampf(n.inclinacao,-.19,.19)
  deslocamento=Basis.from_euler(Vector3(pitch,radial_frontal,0.))*Vector3(.02,.19,DIST_FRONTAL+.05*arrancada)
  fov_alvo=57.
 else:
  # 3P tem orientação própria, por trás do eixo do olhar, não herda
  # a rotação frontal. Joystick continua relativo ao yaw lógico.
  var radial=yaw_camera(n)
  radial_traseira=radial if reinicio else lerp_angle(radial_traseira,radial,1.-exp(-dt*17.))
  var pitch=clampf(n.inclinacao,-.38,.24)
  var enquadrado=preload("res://arcanos.gd").camera_ativa(n,eu) or mira_tatica
  var braco_local=Vector3(.70,.34,1.45) if mira_tatica else (Vector3(.35,.30,1.45) if enquadrado else Vector3(.19,.34,DIST_TRASEIRA+.10*arrancada))
  deslocamento=Basis.from_euler(Vector3(pitch,radial_traseira,0.))*braco_local
  fov_alvo=52. if enquadrado else 61.+arrancada*1.3
 # Respeita o piso da sala e os limites do teto.
 deslocamento.y=clampf(deslocamento.y,pe.y+.38-foco.y,pe.y+2.65-foco.y)
 if reinicio:braco=deslocamento.length()
 var destino=destino_seguro(n,eu,pe,foco,deslocamento,dt)
 cam.fov=fov_alvo if reinicio else lerpf(cam.fov,fov_alvo,1.-exp(-dt*9.))
 if not destino.is_finite():
  cam.position=olhos
  cam.rotation=Vector3(n.inclinacao,yaw_camera(n),0.)
  return
 cam.position=destino
 if mira_tatica:
  # A câmera traseira conserva o olhar do jogo, em vez de recentrar
  # sempre no próprio ator. Nenhuma regra de ação/autoridade é alterada.
  cam.rotation=Vector3(clampf(n.inclinacao,-.38,.24),radial_traseira,0.)
  if mira_cobre_avatar(cam,pe,bool(eu.baixo)):
   cam.position=olhos
   cam.rotation=Vector3(n.inclinacao,yaw_camera(n),0.)
 else:
  cam.look_at(foco)

func passo_transporte(n,eu,centro,rumo,nautico=false,dt=.016667):
 # As malhas GLB não têm cabine interna. Mantém o olhar sobre capô/proa,
 # enquadra o veículo completo nas externas e usa colisão da câmera.
 var cam=n.cam
 var modo=int(n.perspectiva)
 var frente=Vector3(sin(rumo),0,cos(rumo))
 var bus=eu.get("veiculo",0)==2
 var alto=3.86 if nautico else (3.05 if bus else 1.48)
 var olhar:Vector2=n.olhar_veiculo
 var olho=centro+Vector3.UP*alto+frente*(2.6 if nautico else (1.3 if bus else .95))
 var tipo=("lancha" if nautico else ("onibus" if bus else "carro"))+str(modo)
 dt=clampf(dt,.001,.08)
 var reinicio=tipo!=transporte_anterior or centro_veiculo_anterior.distance_to(centro)>6.
 transporte_anterior=tipo
 centro_veiculo_anterior=centro
 if modo==1:
  var rumo_olhar=rumo+olhar.x
  cam.position=olho
  cam.look_at(olho+Vector3(sin(rumo_olhar),olhar.y*.7,cos(rumo_olhar))*8.)
  cam.fov=65.
  inicial=true
  return
 var frontal=modo==2
 var radial=rumo+clampf(olhar.x,-.75,.75) if frontal else rumo+olhar.x+PI
 radial_veiculo=radial if reinicio else lerp_angle(radial_veiculo,radial,1.-exp(-dt*12.))
 var distancia=(7.6 if frontal else 8.5) if nautico else ((5.9 if frontal else 6.5) if bus else (4.45 if frontal else 5.15))
 var foco_veiculo=centro+Vector3.UP*(1.65 if nautico else (1.55 if bus else .96))
 var delta=Vector3(sin(radial_veiculo),0,cos(radial_veiculo))*distancia+Vector3.UP*((1.60 if nautico else 1.03)+olhar.y*1.8)
 var limite=delta.length()
 var dir=delta.normalized()
 var livre=limite_braco(n,foco_veiculo,dir,limite,true,eu,nautico)
 if reinicio:braco_veiculo=livre
 else:braco_veiculo=minf(livre,lerpf(braco_veiculo,livre,1.-exp(-dt*7.)))
 # Evita posicionar a câmera dentro do capô/casco quando junto à parede.
 var minimo=3.8 if nautico else (3.4 if bus else 2.65)
 if livre<minimo or braco_veiculo<minimo:
  cam.position=olho
  cam.look_at(olho+frente*8.)
  cam.fov=65.
  inicial=true
  return
 cam.position=foco_veiculo+dir*braco_veiculo
 cam.look_at(foco_veiculo+Vector3.UP*(.12 if frontal else .25))
 var alvo_fov=57. if frontal else 62.
 cam.fov=alvo_fov if reinicio else lerpf(cam.fov,alvo_fov,1.-exp(-dt*9.))
 inicial=true

