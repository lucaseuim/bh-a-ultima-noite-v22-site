COPIA E COLA ISTO NO CODEX / NA OUTRA IA:

BH — A Última Noite: publicar no GitHub Pages agora que o secret foi atualizado

Contexto confirmado por mim, Lucas, em 22/12/2026 por volta das 14h10 (America/Sao_Paulo):
- Eu atualizei manualmente, no repositório privado lucaseuim/bh-a-ultima-noite, o secret de Actions chamado BH_PUBLISH_TOKEN.
- O token novo foi regenerado por mim e colado por mim direto no campo do secret, em Settings > Secrets and variables > Actions > BH_PUBLISH_TOKEN > Update secret.
- NÃO me peça o token, NÃO peça print do token e NÃO tente usar token colado em chat. Use somente o secret BH_PUBLISH_TOKEN já salvo no GitHub Actions.
- O token anterior GPT-BH, de 7 dias, eu decidi não deletar agora. Não mexa nele e não dependa dele para publicar.

Problema que precisa ser resolvido:
- O GitHub Pages em https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/ ainda estava com pacote antigo de 21/12/2026.
- Foi relatado que uma branch estava dezenas de commits à frente (cerca de 62) e que a publicação não tinha acontecido, com token de sessão inválido.
- Atualizar o secret sozinho NÃO publica nada. É preciso disparar/rodar o workflow de publicação e confirmar o resultado.

O que você deve fazer, nesta ordem:
1. Conferir o estado atual real antes de publicar: branch atual, último commit, workflow de Web/Pages, último run do Actions (sucesso/falha e motivo exato) e qual pacote .pck está hoje no Pages.
2. Integrar com a base atual SEM sobrescrever o trabalho das outras frentes/IAs. Se houver conflito, pare e me mostre o conflito exato em vez de forçar por cima.
3. NÃO alterar gráficos, resolução, iluminação, sombras, reflexos, texturas, shaders, modelos ou materiais. Não reduzir qualidade em silêncio para destravar.
4. Rodar o workflow que exporta o Web e publica no repositório lucaseuim/bh-a-ultima-noite-v22-site usando o secret BH_PUBLISH_TOKEN.
5. Se o Actions falhar, me entregue o erro exato (arquivo, linha e mensagem), o que você já corrigiu e o que falta. Não diga "publicado" se o run falhou.
6. Atenção ao armazenamento do Actions: já chegou a 100% (0,5/0,5 GB, reset em 01/01/2027). Não gere artifacts grandes desnecessários e não configure orçamento US$ 0 sem me explicar antes que isso pode bloquear o Actions.

Confirmação obrigatória no final, item por item:
- Link publicado: https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/
- Commit de origem publicado e commit do site Pages.
- Nome do pacote .pck novo, provando que trocou em relação ao pacote antigo de 21/12/2026.
- Resultado do run do Actions (link ou número do run e status).
- Se o menu Personagem abre com conteúdo, se "Jogar com amigos" abre com conteúdo e se "Sobreviver" entra sem congelar/morrer no carregamento — só afirme o que você realmente testou, e diga o que não deu para testar.
- Deixe claro: este é o Pages auxiliar. O site oficial do ChatGPT Sites é outro endereço e o token do GitHub não publica nele.

Não encerre dizendo só "pronto". Entregue a lista acima completa. Se qualquer item não tiver entrado, nomeie o item faltante.
