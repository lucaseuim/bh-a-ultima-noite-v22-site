# Verificação de missões no modo convidado — 31/12/2026

**Resultado:** o defeito de ausência de missões não foi reproduzido na partida normal de convidado. Foi reproduzida a diferença intencional de modo: em `Explorar sem perseguição` o roteiro de missões fica inativo; o modo `Sobreviver` tem missões, objetivos, ponto/linha/seta no radar. Não sabemos qual modo o jogador utilizou. Não mudar visita nem publicar por hipótese.

## Versão e metodologia

- Pages oficial: `380084c3e15e15d227c8c20f7bf0aa2df0ced08b` (shell de login corrigido), jogo `2f6d730468721790`.
- PCK de 144157168 bytes, SHA-256 `2f6d730468721790a4dc825b7ed8eb52cb67570de7a3c8cb6c4995cbfed3c343` validado antes de executar.
- WebGL Chromium software, viewport móvel 896×414 DPR2, sessão convidado nova em cada fluxo. Clique real no HTML "Jogar como convidado", toque no menu Godot "Jogar solo", configuração de mapa, toque "Sobreviver" ou "Explorar sem perseguição". Nenhuma injeção no PCK.
- Workflows e imagens: [run 53023072111](https://github.com/lucaseuim/bh-a-ultima-noite-v22-site/actions/runs/53023072111), artefatos `guest-map-default` 18354187168, `guest-map-circuit` 18352793745, `guest-map-visit` 18353262741. Digests dos ZIPs conferidos na leitura independente.

| Fluxo real | Estado / HUD observado | Nativo |
|---|---|---|
| Convidado → Jogar solo → Praça Sete (default) → Sobreviver | `modo=sobreviver`, `bhModoVisita=false`; Objetivos; 1/5 A última sessão • 1/3; Coletar fusível • Cine • bilheteria • 14 m; radar com ponto dourado, linha e seta | Catálogo 5, missão ativa, guia inicial, ação 27 presencial em fixture de posição avança passo 0→1 e atualiza GPS para Restaurar energia |
| Convidado → Jogar solo → Circuito completo → Sobreviver | `modo=sobreviver`, `bhModoVisita=false`; Objetivos; 1/8 A última sessão • 1/3; radar com ponto dourado, linha e seta e AP/JAT/ET/DEL/lancha | Catálogo 8 + Operação Último Sinal, objetivos complementares e caso; guia inicial; mesma ação 27 avança a missão |
| Convidado → Jogar solo → Praça Sete → Explorar sem perseguição | `modo=visita`, `bhModoVisita=true`; sem Objetivos/Coletar fusível, sem rota dourada; permanece radar POI do mapa | `ativa=false`, alvo {}, guia {}, botão Objetivos invisível |

Nenhuma perda de contexto nem erros de script/página observados nessas execuções. Renderização software abaixo de 2 FPS, não representa iPhone físico e não é prova de estabilidade ou fluidez. Sem dados de usuário ou login real. Multiplayer real/redes físicas não testados; sem alteração a multiplayer.

## Resultado da automação sem maquiagem

- Job visita SUCCESS. Jobs padrão/circuito FAILURE: a própria fixture esperava `"partida"` na amostra **bruta**, enquanto runtime retorna `"sobreviver"` e **o shell** registra modo normalizado `"partida"`. Os dois jogos iniciaram, a identidade era guest e o HUD está visível nas imagens; os resultados JSON persistiram antes da assertion falha.
- Reavaliação offline dos mesmos três JSONs após corrigir a expectativa: 21/21 verificações de identidade, modo, amostras, ausência de erro e texto OCR normal/visita, além de inspeção visual das três imagens. Não houve nova execução do workflow; não rotular CI antiga como SUCCESS.
- Nativo Godot 4.8 com o pacote intacto: 29/29 predicados nos três fluxos selecionando os botões reais, mais 8/8 verificações novas de interação inicial/avanço/GPS nos dois fluxos normais (posição próxima ao fusível simulada em fixture). Não é WebGL nem teste físico.
- Navegador cloud interativo do Dot não conseguiu WebGL2; Chromium local não possuía binário operacional. A execução acima é do runner de QA, não do navegador cloud interativo.

## Proposta pendente

A alternativa de UX de menor risco, **não publicada**, é uma legenda breve junto ao botão convidado: “Missões: Jogar solo → Sobreviver. Para a campanha completa, escolha Circuito completo. Explorar sem perseguição é modo livre.” Evitar abrir outro modo automaticamente, pois o circuito carrega mais cenário e a ausência de missões em visita é intencional. Aguardar confirmação de qual modo/qual objetivo o usuário verificou antes de modificar gameplay. O site oficial e PCK ficaram intactos.
