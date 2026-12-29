extends RefCounted
# Física arcade ficcional, estado discreto validado pelo anfitrião.
# Estacionamento externo, a leste da cerca interna do Mineirão.
# Rumo 000° aponta para o espaço aberto e a Pampulha, não para a portaria.
const PISTA=26.
const BOCA=Vector2(23.9,201.)
const RUMO_PISTA=0.
const ACESSO=Rect2()
const LIMITE=Rect2(-240.,-240.,1280.,790.)
const SAIDA=Rect2(760.,-240.,280.,790.)
const ROTA=[{"nome":"Pampulha","p":Vector2(5.,114.)},{"nome":"Praça Sete","p":Vector2.ZERO},{"nome":"Mineirão","p":BOCA}]
const SUBIR=18
const DESCER=19
const NIVELAR=21
const CENTRAR=22
const TREM=23
const SAIR_CIDADE=24
const EIXO_PITCH=26
const EIXO_CURVA=31
const POT_ABS=36
const FIM=40
# Parâmetros de jogo arcade, não instruções de aviação real.
const VELOCIDADE_DECOLAR=15.
const BORDA_ROLAGEM=PISTA-3.
const EIXO_SEGURO=1.15
static func preparar(s):
 if not s.has("voo"):s.voo={"pos":BOCA,"rumo":RUMO_PISTA,"nariz":0.,"curva":0.,"vertical":0.,"trem":true,"visitou":0,"aviso":"","pousou":false}
static func frente()->Vector2:return Vector2(-sin(RUMO_PISTA),-cos(RUMO_PISTA))
static func direita()->Vector2:return Vector2(cos(RUMO_PISTA),-sin(RUMO_PISTA))
static func pos_pista(x:float,z:float)->Vector2:return BOCA+direita()*x+frente()*z
static func ponto_solo(s,deslocamento:Vector2)->Vector2:
 return pos_pista(s.x,s.z)+direita()*deslocamento.x+frente()*deslocamento.y
static func localidade(p:Vector2)->String:
 if p.distance_to(Vector2(5,114))<62.:return "Pampulha"
 if p.distance_to(Vector2.ZERO)<62.:return "Praça Sete"
 if p.distance_to(BOCA)<40.:return "Mineirão • estacionamento externo"
 return "Belo Horizonte"
static func perto_pista(p:Vector2)->bool:
 var d=p-BOCA;var eixo=d.dot(frente())
 return eixo>=-3. and eixo<=PISTA and absf(d.dot(direita()))<1.8
static func pedestre(_p:Vector2)->bool:return false # nenhuma expansão do mapa terrestre
static func saida_cabine(s)->Vector2:
 return ponto_solo(s,Vector2(-3.9,5.55))
static func heading_delta(a:float,b:float)->float:return absf(wrapf(a-b,-PI,PI))
static func comandos(s,op:int)->bool:
 preparar(s)
 var a=s.voo
 if op>=EIXO_PITCH and op<EIXO_PITCH+5:
  a.nariz=(op-EIXO_PITCH-2)*.5
  # Um movimento horizontal não deve interromper a saída automática.
  if a.nariz!=0.:a.subida_auto=false
  if s.fase!=2 and a.nariz<0.:a.decolar_solicitado=false
  if s.fase==1 and s.potencia>0 and a.nariz>=1.:
   a.decolar_solicitado=true
   s.potencia=4
  if s.fase==0 and a.nariz<-.4 and s.z>0. and s.potencia==0:s.fase=1
  return true
 if op>=EIXO_CURVA and op<EIXO_CURVA+5:
  var e=(op-EIXO_CURVA-2)*.5
  if s.fase==2:a.curva=e
  else:s.leme=e;a.curva=e
  return true
 if op>=POT_ABS and op<POT_ABS+5:
  s.potencia=op-POT_ABS
  if s.fase==0 and s.potencia>0:s.fase=1
  if s.potencia==0:a.decolar_solicitado=false
  elif s.fase==1 and a.nariz>=1.:
   a.decolar_solicitado=true
   s.potencia=4
  return true
 if s.fase!=2:return false
 match op:
  8:s.potencia=mini(4,s.potencia+1)
  9:s.potencia=maxi(0,s.potencia-1)
  10:a.curva=clampf(a.curva-.32,-1.,1.)
  11:a.curva=clampf(a.curva+.32,-1.,1.)
  SUBIR:a.subida_auto=false;a.nariz=clampf(a.nariz+.24,-1.,1.)
  DESCER:a.subida_auto=false;a.nariz=clampf(a.nariz-.24,-1.,1.)
  NIVELAR:a.nariz=0.;a.subida_auto=false
  CENTRAR:a.curva=0.
  TREM:a.trem=not a.trem
  _:return false
 return true
static func pode_decolar(s)->bool:
 return s.fase==1 and s.v>=VELOCIDADE_DECOLAR and absf(s.x)<=EIXO_SEGURO+.05 and s.z<PISTA-3. and s.porta and s.cabine and s.piloto>0 and s.get("corredor",{}).is_empty()

# Taxi arcade: eixo lateral é posição-alvo limitada, não deslocamento infinito.
# Sem viés lateral, sem reinício de posição ao frear/atingir fim.
static func rolagem(s,delta:float)->String:
 preparar(s)
 var a=s.voo
 var dt=clampf(delta,0.,.2)
 var reversa=s.potencia==0 and s.v<=.05 and a.nariz<-.4 and s.z>.04
 if reversa:
  s.z=maxf(0.,s.z-8.*dt)
  s.x=move_toward(float(s.x),a.curva*EIXO_SEGURO,dt*2.2)
  a.aviso="Ré de jogo • mantenha ↓"
  if s.z<=.04:s.z=0.;s.fase=0;a.aviso="Estacionamento • acelere"
  a.pos=pos_pista(s.x,s.z)
  return "re"
 var restante=maxf(0.,BORDA_ROLAGEM-s.z)
 # Limite de velocidade por espaço restante evita sair da pista; desaceleração
 # conservadora com clamp final apenas da coordenada, nunca teleporta ao início.
 var alvo=minf(5.*s.potencia,sqrt(2.*17.*restante))
 s.v=move_toward(float(s.v),alvo,dt*(16. if alvo>s.v else 17.))
 s.x=move_toward(float(s.x),a.curva*EIXO_SEGURO,dt*(1.6+minf(3.,s.v*.06)))
 s.leme=a.curva
 s.z=minf(BORDA_ROLAGEM,s.z+s.v*dt)
 a.pos=pos_pista(s.x,s.z)
 if s.potencia>0 and pode_decolar(s) and (a.nariz>=.35 or a.get("decolar_solicitado",false)):
  decolar(s)
  return "decolou"
 if restante<=.05 or s.z>=BORDA_ROLAGEM-.01:
  s.v=0.;s.potencia=0;s.fase=0;a.decolar_solicitado=false;a.aviso="Fim da pista • mantenha ↓ para retornar"
  return "fim"
 if s.potencia==0 and s.v<=.05:
  s.v=0.;s.fase=0;a.aviso="Parado • ↓ para ré, potência para avançar"
  return "parado"
 a.aviso="Segure ↑ para decolar" if pode_decolar(s) else "Acelere e mantenha ↑"
 return "taxi"

static func decolar(s):
 preparar(s)
 var a=s.voo
 a.pos=pos_pista(s.x,s.z);a.rumo=RUMO_PISTA;a.subida_auto=a.nariz<.35;a.vertical=4.8;a.decolar_solicitado=false;a.trem=true;a.pousou=false;a.aviso=""
 s.altura=.45;s.fase=2
static func passo(s,delta:float)->String:
 if s.fase!=2:return ""
 preparar(s)
 var a=s.voo
 # Subpassos para quadros lentos, sem avançar vários segundos ao retomar.
 var restante=clampf(delta,0.,.32)
 while restante>.000001:
  var dt=minf(restante,.05)
  var evento=_integrar(s,a,dt)
  if evento!="":return evento
  restante-=dt
 return ""

static func _integrar(s,a,dt:float)->String:
 s.v=move_toward(float(s.v),12.+7.*float(s.potencia),dt*5.)
 a.rumo=wrapf(a.rumo-a.curva*dt*1.12,-PI,PI)
 a.pos+=Vector2(-sin(a.rumo),-cos(a.rumo))*s.v*dt
 if s.altura>=22.:a.subida_auto=false
 var comando_vertical=.65 if a.get("subida_auto",false) else float(a.nariz)
 var alvo_vertical=comando_vertical*13.-maxf(0.,14.-s.v)*.35
 var resposta=52. if a.vertical*alvo_vertical<0. else (32. if comando_vertical!=0. else 24.)
 a.vertical=move_toward(float(a.vertical),alvo_vertical,dt*resposta)
 s.altura=clampf(float(s.altura)+float(a.vertical)*dt,0.,130.)
 if s.altura>=130.:a.vertical=minf(0.,a.vertical)
 if a.pos.distance_to(Vector2(5.,114.))<62.:a.visitou=int(a.visitou)|1
 if a.pos.distance_to(Vector2.ZERO)<62.:a.visitou=int(a.visitou)|2
 if not LIMITE.has_point(a.pos):
  a.pos=a.pos.clamp(LIMITE.position+Vector2.ONE,LIMITE.end-Vector2.ONE);a.aviso="Limite do mapa • vire de volta"
 if s.altura<.08 and a.vertical<-.1:
  if perto_pista(a.pos) and heading_delta(a.rumo,RUMO_PISTA)<.42 and a.trem:
   a.pousou=true;a.aviso="Pouso concluído";s.fase=1;s.x=(a.pos-BOCA).dot(direita());s.z=(a.pos-BOCA).dot(frente());s.potencia=0;s.v=clampf(s.v,0.,18.);s.altura=0.;s.leme=0.
   a.vertical=0.;a.curva=0.;a.nariz=0.;a.rumo=RUMO_PISTA;a.subida_auto=false
   return "pouso"
  # Limite de segurança arcade: recuperar altura sem apagar posição.
  s.altura=.5;a.vertical=2.;a.nariz=0.;a.subida_auto=true;a.aviso="Altitude mínima fora da pista • suba"
  return "altura_minima"
 return ""
static func pode_escapar(s)->bool:return s.fase==2 and s.has("voo") and s.altura>=30. and SAIDA.has_point(s.voo.pos)
static func transformacao(s)->Transform3D:
 preparar(s)
 var a=s.voo
 var p:Vector2=a.pos if s.fase==2 else pos_pista(s.x,s.z)
 var rumo:float=a.rumo if s.fase==2 else RUMO_PISTA
 var pitch:float=clampf(a.vertical/13.,-1.,1.)*.28 if s.fase==2 else 0.
 var roll:float=-a.curva*.24 if s.fase==2 else 0.
 return Transform3D(Basis.from_euler(Vector3(pitch,rumo,roll)),Vector3(p.x,s.altura,p.y))
