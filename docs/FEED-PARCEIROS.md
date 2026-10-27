# Feed dos parceiros — correção no ambiente de testes

## Causa e evidência

O teste `tests/feed-partners.mjs` reproduziu a falha antes da alteração: A e B tinham o mesmo vínculo ativo e nenhuma amizade; o POST criava a publicação e A a via, mas o GET do Feed de B retornava lista vazia. O teste parou com `An active partner sees an individual post without friendship`, recebendo `undefined` em vez do ID do post.

Havia três filtros independentes exigindo amizade: a consulta do Feed, a autorização de um post (`canPost`) e a visibilidade do perfil do autor. O vínculo já era reconhecido como `partner`, mas não concedia acesso. No navegador, a atualização periódica da área Feed carregava os status e não os posts.

## Alterações

- `lib/social-service.ts`: um único critério de público para lista e acesso direto. Autor, parceiro de vínculo atual com exatamente duas pessoas e amigos aceitos podem ver publicações permitidas. Bloqueio em qualquer direção impede acesso; perfil privado continua acessível apenas ao titular. Não cria amizade entre os parceiros. Depois de desvincular, a permissão derivada do vínculo desaparece; amizades individuais já existentes mantêm sua regra anterior.
- Posts individuais retornam ID, autor, horário e `status: published`. Não há rascunhos em `cd_posts`: os compartilhamentos do casal ficam em `cd_share_proposals` até a dupla autorizar.
- O GET `/api/social?action=feed` inclui `pending`, somente para o casal ativo e sem bloqueio. Mostra o texto a aprovar ou o nome de quem ainda precisa aprovar, sem expor detalhes da atividade aos amigos.
- `lib/game-service.ts`: resposta distingue `pending_approval` e `published`; aviso genérico na central, aprovação da revisão exata e proteção contra texto alterado durante a autorização. Aprovação dupla continua obrigatória, sem divulgar respostas ou descrições privadas no Feed.
- `public/social.js`, `public/game.js`, `public/index.html`: área de aprovações, botão de atualizar, revalidação ao voltar ao app/reconectar e a cada 15 segundos com o Feed visível. Preserva comentários abertos e páginas antigas durante atualização automática. Respostas atrasadas de outra sessão são descartadas. Scripts têm versões novas.
- Paginação do Feed por data e ID, com cursor, evita duplicar/pular registros quando há nova publicação durante a leitura. Offset antigo permanece compatível para perfis/clientes anteriores.

Nenhuma migração, remoção de registros, mudança de infraestrutura ou ativação de armazenamento pago é necessária. O trabalho de anexos ficou na outra cópia, na branch `feat/chat-private-media`, sem entrar nesta entrega.

## Validação

- 16 suítes em `node tests/run.mjs`: passaram. Incluem histórico de chat, stories de visualização única, convites, sessões, calendário, jogos, consentimento, XP, notificações e transporte push no runtime Cloudflare.
- Novos testes de API: parceiro sem amizade, acesso direto e perfil, comentários/curtidas, perfil privado, estranho/solteiro sem amizade, amizade autorizada, bloqueio, desvínculo, pendência sem publicação, revisão antiga negada, aprovação e paginação com inserção concorrente.
- Novo teste de navegador simulado: retorno do segundo plano, reconexão, recuperação de falha, refresh durante requisição, isolamento de sessão, preservação de comentários e páginas antigas.
- TypeScript sem erros; empacotamento Worker com Wrangler `--dry-run` concluído.
- Prévia local no navegador: A publicou, B leu sem amizade. B aprovou uma conquista pendente e o post ficou visível em B e A. Conferência visual na largura de 390 px; imagem em `outputs/feed-partners-mobile.png`, com dados fictícios.

## Limite da validação e teste real pendente

Os testes de API e a prévia usam identidades fictícias e simulam o provedor de autenticação; não equivalem a dois logins reais do Supabase nos aparelhos. Após publicar no app de testes, validar com as duas contas reais: A publica uma novidade individual, B abre o Feed e toca em Atualizar Feed; depois repetir voltando do segundo plano. Em conquistas do casal, conferir a pendência e a segunda aprovação. Esta validação real ainda está pendente e a correção não deve ser anunciada como validada nos aparelhos até sua conclusão.

Próximo documento da sequência, após esta etapa: `clima_a_dois_arquitetura_privado_jogos_realtime.md`. Não foi iniciado nesta entrega.
