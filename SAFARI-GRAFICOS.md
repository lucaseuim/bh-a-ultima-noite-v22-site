# Safari: separar nitidez de travamento

Este teste usa a mesma versão do jogo. Não altera modelos, skins, texturas, câmera, movimento ou ações. Sem parâmetro, a resolução original continua valendo. Não há opção nova no menu.

- Controle: abrir a prévia Web desta branch sem parâmetro.
- Nitidez: acrescentar `?teste-grafico=nitido` ao endereço da prévia. O iPhone pode renderizar até 1,2 pixel por ponto, com teto de 450 mil pixels no aumento experimental.
- Carga reduzida: `?teste-grafico=leve`. Reduz o lado do buffer em 16%, ou a área em aproximadamente 29%. Não é recomendação de qualidade final; ajuda a saber se o gargalo acompanha a resolução.

Em Safari real e no mesmo iPhone, abrir como convidado, escolher **Sobreviver / Solo**, usar a mesma câmera da Praça Sete, observar 10 s parado e repetir 20 s andando e virando no mesmo trajeto. Comparar picos de duração de quadros (p95 e acima de 50 ms, se houver gravação com o inspetor), não apenas FPS médio. Usar as mesmas opções e repetir cada condição. Se reduzir o buffer não reduzir os picos, investigar carregamento, simulação ou CFTV na branch de fluidez. Se reduzir, medir custo de iluminação/reflexos/chuva antes de sacrificar a nitidez. Não publicar a variante nítida sem verificar fluidez.

Verificação em ambiente de desenvolvimento: `node teste-grafico.cjs` e `python3 verificar.py`. O PCK atual abriu Sobreviver na Praça Sete em Godot 4.8 sem renderização; o personagem andou 9,70 m em três segundos (p95 local de 7,09 ms parado, 7,13 ms andando). É um teste apenas de simulação nativa, não uma medida de Safari, GPU ou desempenho esperado no iPhone. No navegador em nuvem, a partida não abriu porque WebGL 2 não estava disponível. A validação no aparelho permanece pendente.
