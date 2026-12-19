# BH — A Última Noite

[Jogar no GitHub Pages](https://lucaseuim.github.io/bh-a-ultima-noite-v22-site/)

## Atualizar pelo Codespaces

1. Edite e teste o jogo no repositório privado. Exporte com o Godot 4.7.2 e o preset Web em uma pasta temporária.
2. Neste repositório público, atualize a distribuição em `dist/`. Preserve a capa, o carregamento do motor compactado, o perfil local, o rádio, os ícones, a configuração do iOS e o tratamento de perda de contexto WebGL. Ao trocar o PCK, atualize nome, tamanho e referências em index.html e index.service.worker.js. Incremente CACHE_VERSION a cada lançamento. Mantenha fontes, anexos e credenciais fora deste repositório.
3. Rode `python3 verificar.py` e `python3 -m http.server 8000 --directory dist`. Na prévia, teste Jogar como convidado → Sobreviver / Solo. Verifique a movimentação e a entrada no cinema. Confira o diff antes de enviar.
4. Integre a versão testada em `main`. O workflow [Publicar V22](https://github.com/lucaseuim/bh-a-ultima-noite-v22-site/actions) publica automaticamente a pasta dist no mesmo endereço. Verifique o resultado e o nome do pacote servido.

O perfil e o progresso são locais a este domínio e navegador.
