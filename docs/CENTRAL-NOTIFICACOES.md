# Central de Notificações — versão de testes

O sino abre a caixa de entrada autenticada em `/notificacoes`. A central é uma tela independente do Cantinho; não foi acrescentada aba ao menu inferior. Há sino no Feed, no cabeçalho geral e no Chat. Voltar retorna à tela de origem e a rota permanece ao atualizar a página ou recuperar a sessão.

As preferências ficam em Cantinho → Configurações → Preferências de notificações. Os controles antigos de avisos em Privado apontam para esse mesmo lugar. A escolha anterior de silenciar jogos foi preservada e pode ser alterada ali, sem conceder maioridade ou participação em jogos. A nova categoria Curtidas e comentários controla seu canal de entrega.

## Uso

- Todas / Não lidas, cartões com resumo seguro, horário relativo e data absoluta acessível.
- Leitura individual, abertura do destino após autorização e Marcar todas como lidas. Visitar a central não marca avisos como lidos.
- Badge usa a contagem completa do servidor, com `9+` no desenho e quantidade completa no rótulo acessível. Não depende dos últimos cem registros.
- Carregamento, erro com nova tentativa, estado vazio e páginas de vinte itens. Revalidação ao abrir, recuperar foco/visibilidade e pelo mecanismo de atualização já existente, com intervalo mínimo de quinze segundos para recarregar a lista. Mensagens de push em primeiro plano também atualizam a central.
- Respostas antigas não substituem a conta atual; mutações invalidam carregamentos anteriores. Horários se atualizam sem recriar cartões iguais nem retirar o foco do leitor de tela.

## Dados e segurança

Reutiliza `cd_notifications`; não há lista demonstrativa na versão publicada. A central mantém seu histórico independentemente da assinatura de push, de erros de envio ou de categorias silenciadas. Resumos usam mensagens fixas: não incluem perguntas, respostas, comentários, texto de atividade, imagens ou detalhes íntimos. Cada consulta, contador e alteração exige a identidade autenticada e escopo individual, com bloqueios aplicados no servidor.

Mensagens do casal e conversas privadas abrem o vínculo exato; salas devem continuar ativas e autorizadas. Publicações são verificadas pela permissão atual do Feed, atividades usam a autorização original do módulo e amizades são revalidadas. Conteúdo removido, expirado ou sem acesso informa “Esse conteúdo não está mais disponível”. Uma notificação lida continua navegável quando o destino é válido. O mecanismo de status de visualização única não foi alterado.

Cliques em push usam o mesmo resolvedor da central. O recebimento continua sujeito à autorização do aparelho, às preferências e ao prazo do canal. Ao clicar, a leitura anterior ou o prazo curto de entrega não impedem por si só navegar ao conteúdo ainda autorizado; se a entrega não for mais recuperável, abre-se a central.

A migração `0015_notification_center.sql` acrescenta índices por destinatário/data e destinatário/leitura, e eventos transacionais de curtida, comentário e publicação. Os identificadores de evento impedem duplicações. Novos lançamentos de XP usam o evento canônico já criado pelo lançamento; duplicatas históricas conhecidas são omitidas da listagem e do contador sem apagar os registros existentes.

Não foi introduzida exclusão de histórico antigo: a política de retenção da central permanece preservada. A fila de entrega de push mantém sua expiração própria e não remove os avisos da caixa de entrada.

## Endpoints

Todos são da mesma origem, com cookie HttpOnly já existente. POST exige Origin correto e JSON, valida os dados e limita alterações por conta.

| Operação | Endpoint |
|---|---|
| Listagem e próxima página | `GET /api/notifications?filter=all|unread&cursor=...` |
| Contagem completa | `GET /api/notifications?action=count` |
| Ler um aviso | `POST /api/notifications`, `{action:"read",id}` |
| Ler todos até o instante do servidor | `POST /api/notifications`, `{action:"read-all"}` |
| Resolver destino, revalidar acesso e marcar leitura | `POST /api/notifications`, `{action:"open",id}` |
| Publicação atualmente autorizada | `GET /api/notifications?action=post&id=...` |
| Clique em entrega de push | `POST /api/push`, `{action:"open-event",deliveryId}` |

O cursor contém somente data e identificador do aviso; não permite mudar o destinatário. Leituras são idempotentes. Não há texto privado em URL de push.

## Validação

- Suíte nova: isolamento de duas contas vinculadas, resumos seguros, contador com 125 registros, cursor sem duplicação, filtros, leitura idempotente, leitura explícita, CSRF, eventos do Feed, bloqueios, exclusão de publicação, expiração de sala, desvinculação, atividade e evento recebido durante leitura em lote.
- Regressões: autenticação, convites e XP, calendário, amigos, chats, partidas, status de visualização única, cache do PWA e transporte push no runtime Cloudflare.
- Prévia local com contas fictícias em 390×844: sino do Feed e do Chat, voltar ao Chat, rota direta após atualização, leitura individual, leitura em lote com badge zero, estado vazio, conversa exata após leitura e separação das preferências.
- TypeScript, sintaxe e compilação do Worker conferidos antes da publicação.

O recebimento push no iPhone foi confirmado pelo usuário antes desta alteração. A nova central ainda precisa da conferência física no PWA do iPhone e do Android; o teste de entrega no Android continua pendente. Publicar somente `develop` no ambiente de testes existente e não promover `main` a produção sem essa validação.

## Publicação e reversão

Aplicar a migração aditiva ao D1 de testes após registrar o checkpoint Time Travel em `backups/` (ignorado pelo Git), depois publicar o Worker e os arquivos versionados. Não há novos segredos. Versões anteriores podem continuar lendo a tabela; em reversão, preservar tabelas, avisos e índices. Não restaurar o banco automaticamente: uma restauração também desfaria registros legítimos posteriores ao checkpoint.
