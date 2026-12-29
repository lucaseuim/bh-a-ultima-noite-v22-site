extends RefCounted
# Estado replicado pelo snapshot de missões. Só o anfitrião aplica comandos.
const V=preload("res://jato_voo.gd")
const PORTAL=V.BOCA+Vector2(-3.9,-5.55)
const INICIO=48700
const RADIO=41
const FIM=INICIO+RADIO+16
const ETAPAS=["Reparar motor","Reparar porta","Verificar sistemas"]
const PISTA=V.PISTA
# Waypoints dentro da malha original; 0 = cockpit, 1 = porta principal.
# O host valida cada passo, as portas e a ocupação; sem posições arbitrárias.
const CORREDOR=[-5.28,-4.63,-4.05,-3.35,-2.90,-2.35,-1.80,-1.25,-.70,-.15,.40,.95,1.50,2.05,2.60,3.16]
const ENTRADA=1
const LINHAS=[4,7,10,13]

static func andando(s,id):
	return s.get("corredor",{}).has(id)

static func ponto(s,id):
	return int(s.get("corredor",{}).get(id,-1))

static func parado(s):
	return s.fase==0 and is_zero_approx(s.v)

static func livre_corredor(s,id,pos):
	for outro in s.get("corredor",{}):
		if outro!=id and int(s.corredor[outro])==pos:return false
	return true

static func linha(banco):
	return LINHAS[clampi(floori((banco-1)/2.),0,3)]

static func todos_sentados(s):
	return s.get("corredor",{}).is_empty()

static func reserva(s,id):
	if s.bancos.get(id,0)>0:return s.bancos[id]
	for b in range(1,9):
		if not s.bancos.values().has(b):return b
	return 0

static func mover(s,id,d):
	if not parado(s) or not andando(s,id):return
	var origem=ponto(s,id)
	var destino=clampi(origem+d,0,CORREDOR.size()-1)
	if destino==origem or not livre_corredor(s,id,destino):return
	if (origem==0 or destino==0) and s.cabine:return
	if destino==0 and s.piloto!=0 and s.piloto!=id:return
	s.corredor[id]=destino

# Teste Lucas exige autorização no controlador local (perfil, servidor solo),
# e também confere o modo e a identidade do ator na própria simulação.
static func portal(j)->Vector2:
	var s=j.missoes.estado.get("jato",{})
	if s.get("fase",-1)==0 and (s.get("voo",{}).get("pousou",false) or absf(s.get("z",0.))>.1):return V.saida_cabine(s)
	return PORTAL

# Cada reparo exige presença real no componente; nenhuma câmera automática.
static func ponto_reparo(s)->Vector2:
	return V.ponto_solo(s,[Vector2(-3.85,-5.55),Vector2(-3.9,5.55),Vector2(-3.1,9.2)][mini(int(s.etapa),2)])

static func proximo_interacao(j,u,s)->bool:
	if not pode(j,u) or j.preparo>0 or s.fase!=0:return false
	if s.etapa<3:return u.p.distance_to(ponto_reparo(s))<=2.2
	return u.p.distance_to(V.saida_cabine(s))<=2.2

static func bloqueia(j,p)->bool:
	var s=j.missoes.estado.get("jato",{})
	if s.get("fase",0)==2:return false
	var c=V.pos_pista(s.get("x",0.),s.get("z",0.))
	# Colisão do corpo no solo, sem bloquear as próprias aproximações.
	return absf(p.x-c.x)<1.68 and absf(p.y-c.y)<9.0

static func proximo_visual(j,u,raio=-1.)->bool:
	if u.is_empty():return false
	var s=j.missoes.estado.get("jato",{})
	var p=portal(j)
	if not s.is_empty():
		p=s.get("voo",{}).get("pos",portal(j)) if s.fase==2 else V.pos_pista(s.x,s.z)
	if raio<0.:raio=301. if s.get("radio_lj",0)>0 else 65.
	return u.p.distance_to(p)<raio or u.p.distance_to(PORTAL)<40.

static func teste_autorizado(j,u):
	if not j.visita or not j.ensaio_lucas or not j.unido or j.mapa!=0 or j.fim!="" or u.is_empty() or u.k or u.hp<=0:return false
	if not j.jogadores.has(1) or not is_same(j.jogadores[1],u):return false
	for id in j.jogadores:
		if int(id)>0 and int(id)!=1:return false
	return true

static func pode(j,u):
	return j.mapa==0 and j.unido and (not j.visita or teste_autorizado(j,u)) and u.hp>0 and not u.k and not u.get("oculto",false) and not u.get("capturado",false) and not u.get("veiculo",0) and not u.get("lancha",false) and not u.get("lancha_passageiro",false) and not u.get("andar_cine",0) and not u.has("arrasto") and not u.has("arrastado") and not u.has("reparo_lancha") and u.get("incapacitado",0.)<=0 and u.get("elevador",0.)<=0 and j.fim==""

# Só o atalho autenticado pode criar este estado. Entrada real pelo portal;
# os reparos, embarque e comandos do piloto continuam sendo ações normais.
static func preparar_teste(j,u):
	if not teste_autorizado(j,u) or j.preparo>0 or u.has("aeroporto") or not j.livre(PORTAL,false,0):return false
	var m=j.missoes.estado
	m.jato_demo=true
	if not pode(j,u):
		m.erase("jato_demo")
		return false
	m.jato=novo()
	u.p=ponto_reparo(m.jato)+Vector2(1.,0.)
	u.margem_segura=u.p
	j.bolsa.avisar(u,"Teste Lucas • estacionamento externo do Mineirão • aproxime-se de cada componente • sem salvar")
	return true

static func novo():
	return {etapa=0,tecnico=0,resta=0.,bancos={},corredor={},piloto=0,porta=false,cabine=false,potencia=0,v=0.,z=0.,x=0.,leme=0.,altura=0.,fase=0}

static func sair(s,id):
	s.bancos.erase(id)
	s.get("corredor",{}).erase(id)
	if id==s.tecnico:
		s.tecnico=0
		s.resta=0.
	if id==s.piloto:
		var manter_pouso=s.fase==0
		s.piloto=0
		s.cabine=false
		s.porta=false
		s.potencia=0
		s.leme=0.
		s.fase=0
		if not manter_pouso:
			s.z=0.
			s.x=0.
		s.v=0.
		s.altura=0.

static func agir(j,u,a):
	if not pode(j,u):return
	var id=null
	for candidato in j.jogadores:
		if is_same(j.jogadores[candidato],u):
			id=candidato
			break
	if id==null or id<=0:return
	var m=j.missoes.estado
	var op=a-INICIO
	if op>=RADIO and op<=RADIO+16:
		var estado=m.get("jato",novo())
		if j.preparo>0 or not (estado.bancos.has(id) or (estado.fase==0 and u.p.distance_to(V.pos_pista(estado.x,estado.z))<=14.)):return
		estado.radio_lj=op-RADIO
		estado.radio_inicio=Time.get_unix_time_from_system()
		estado.radio_relogio=j.tempo
		m.jato=estado
		return
	# A aeronave no estacionamento não troca a câmera/controles.
	# Ações de solo validam distância, fase e ator no host.
	if not u.has("aeroporto"):
		if op not in [0,2,3] or j.preparo>0:return
		if not m.has("jato"):
			if u.p.distance_to(ponto_reparo(novo()))>2.2:return
			m.jato=novo()
		var terra=m.jato
		if not proximo_interacao(j,u,terra):return
		if j.visita:m.jato_demo=true
		if terra.etapa<3 and not terra.tecnico and op in [0,2]:
			terra.tecnico=id
			terra.resta=3.
		elif terra.etapa==3 and op==3 and not terra.porta and parado(terra) and livre_corredor(terra,id,ENTRADA):
			var banco=reserva(terra,id)
			if banco<=0:return
			terra.bancos[id]=banco
			terra.corredor[id]=ENTRADA
			u.aeroporto=u.p
			u.vel=0.
			u.p=Vector2(3000+id%10*2,-3000)
		return
	if not m.has("jato"):return
	var s=m.jato
	if not s.has("corredor"):s.corredor={}
	if s.fase==2:
		if s.piloto!=id or not s.bancos.has(id) or not s.porta or not s.cabine or not todos_sentados(s):return
		if s.get("fuga_confirmada",0.)>0.:return
		if op==V.SAIR_CIDADE:
			if V.pode_escapar(s):s.fuga_confirmada=5.
		else:V.comandos(s,op)
		return
	var bordo=s.bancos.has(id)
	if not bordo:
		u.erase("aeroporto")
		return
	if op==1:return
	if op==4 and bordo and (not s.cabine or s.piloto==id and ponto(s,id)==0) and (s.piloto==0 or s.piloto==id) and parado(s) and ponto(s,id) in [0,ENTRADA] and livre_corredor(s,id,0):
		s.piloto=id
		s.bancos[id]=0
		s.corredor.erase(id)
	elif op==5 and bordo and not s.porta and parado(s) and ponto(s,id)==ENTRADA:
		var saida=V.saida_cabine(s) if s.get("voo",{}).get("pousou",false) or absf(s.z)>.1 else u.aeroporto
		if not j.livre(saida,false,0):return
		sair(s,id)
		u.erase("aeroporto")
		u.p=saida
		u.margem_segura=saida
	elif op==14 and bordo and parado(s) and not andando(s,id):
		var pos=0 if s.piloto==id else linha(s.bancos[id])
		if livre_corredor(s,id,pos):s.corredor[id]=pos
	elif op in [15,16] and bordo:
		mover(s,id,-1 if op==15 else 1)
	elif op==17 and bordo and parado(s) and andando(s,id) and s.piloto!=id:
		var destino=0
		for banco in range(1,9):
			if linha(banco)==ponto(s,id) and (s.bancos[id]==banco or not s.bancos.values().has(banco)):
				destino=banco
				break
		if destino>0:
			s.bancos[id]=destino
			s.corredor.erase(id)
	elif s.piloto==id:
		if op>=V.EIXO_PITCH and op<=V.FIM:
			if s.porta and s.cabine and todos_sentados(s):V.comandos(s,op)
			return
		match op:
			6:
				if s.fase==0 and s.v==0:s.porta=not s.porta
			7:
				if parado(s):s.cabine=not s.cabine
			8:
				if s.porta and s.cabine and todos_sentados(s):
					s.fase=1
					s.potencia=mini(4,s.potencia+1)
			9:
				V.comandos(s,V.POT_ABS)
			10,11:
				if s.fase==1:
						V.preparar(s)
						s.leme=clampf(s.leme+(-.6 if op==10 else .6),-1.,1.)
						s.voo.curva=s.leme
			12:
				if s.porta and s.cabine and todos_sentados(s):
					V.preparar(s)
					s.voo.decolar_solicitado=true
					if s.fase==0:s.fase=1
					s.potencia=4
			13:
				if parado(s) and not s.cabine and livre_corredor(s,id,0):
					for banco in range(1,9):
						if not s.bancos.values().has(banco):
							s.bancos[id]=banco
							s.piloto=0
							s.corredor[id]=0
							break

static func passo(j,dt):
	if j.fim!="":return
	var s=j.missoes.estado.get("jato")
	if s==null:return
	if not s.has("corredor"):s.corredor={}
	for id in s.bancos.keys():
		var v=j.jogadores.get(id)
		if v==null or not v.has("aeroporto") or not pode(j,v):sair(s,id)
	if s.tecnico:
		var t=j.jogadores.get(s.tecnico)
		if t==null or t.has("aeroporto") or not pode(j,t) or t.p.distance_to(ponto_reparo(s))>2.2:sair(s,s.tecnico)
		else:
			s.resta=maxf(0.,s.resta-dt)
			if s.resta==0:
				s.etapa+=1
				s.tecnico=0
	if not s.fase:
		if s.piloto>0 and s.porta and s.cabine and todos_sentados(s) and s.potencia==0 and s.z>.05 and s.get("voo",{}).get("nariz",0.)<-.4:s.fase=1
		else:return
	if s.fase==2:
		if s.get("fuga_confirmada",0.)>0.:
			s.fuga_confirmada=maxf(0.,s.fuga_confirmada-dt)
			if s.fuga_confirmada==0.:
				j.missoes.estado.concluidas.append("jato")
				j.fim="Sobreviventes escaparam de jatinho • %d a bordo"%s.bancos.size()
			return
		V.passo(s,dt)
		return
	V.rolagem(s,dt)
