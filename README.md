# Clima a Dois

App web para registrar o dia de cada pessoa e as memórias do casal. Sites hospeda o front-end e as rotas HTTP; D1 guarda os registros; Supabase Auth valida contas independentes de ChatGPT.

## Configuração

Configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` nas variáveis do Site. Não use uma chave service_role. Na configuração de autenticação do Supabase, habilite e-mail/senha, confirme o Site URL e autorize o URL de retorno exato do app em Auth > URL Configuration. Para cadastros de pessoas fora da equipe do projeto, configure um remetente SMTP de produção: o envio padrão do Supabase tem restrições de destinatários e volume. Confirmação e recuperação precisam de um teste real de entrega após essa configuração.

A página de entrada pode ser pública; todas as rotas de dados exigem uma sessão válida. Os cookies de sessão são HttpOnly, Secure e SameSite=Lax. O servidor consulta `/auth/v1/user`; não aceita IDs enviados pelo cliente para autorizar acesso. Operações de escrita validam Origin.

## Modelo de acesso

- Cada conta tem um calendário pessoal; seu par atual pode ler, mas não editar.
- O calendário “Nós dois” pertence ao espaço do casal; ambos podem editar.
- Convites são armazenados como hash, duram sete dias, só funcionam uma vez e são substituídos por uma nova geração.
- Um índice exclusivo limita cada espaço a duas pessoas e impede que uma conta participe de dois espaços simultaneamente.
- Ao desvincular, ambos perdem a leitura dos registros do outro. Registros pessoais permanecem com o autor. Anotações compartilhadas ficam arquivadas no espaço anterior; um novo casal não herda essas anotações.
- A exportação inclui os registros visíveis; a importação não escreve no calendário pessoal do par.
- O encerramento no app apaga perfil e registros pessoais e bloqueia acesso. A identidade Supabase e anotações compartilhadas arquivadas não são excluídas automaticamente. Exclusão integral no provedor e publicação nas lojas são trabalho posterior.

## Histórico anterior

O histórico original só pode ser reivindicado por uma sessão com o e-mail original confirmado pelo Supabase. A migração copia os registros sem removê-los da tabela anterior e guarda a reivindicação para não sobrescrever alterações posteriores. A interface mostra esse histórico em “Anteriores”. Não há importação automática de caches locais de outras contas; backups antigos podem ser importados explicitamente.

## Validação

`node tests/storage.mjs` exercita o serviço real com SQLite e um provedor de identidade simulado: isolamento de pessoas e casais, verificação de sessão, CSRF, migração anterior, expiração/cancelamento de convite, capacidade do casal, edição concorrente, exclusão e recriação de registros, desvinculação e encerramento do acesso.

`npx tsc --noEmit` e o build do Sites validam os tipos e a compilação. O teste do formulário e do calendário no navegador usa dados fictícios em uma página temporária, removida antes do build. Nenhuma conta de usuário ou mensagem real é criada nos testes.

## Percepções do par

“Minha percepção” registra como a pessoa percebeu o par, separadamente do relato pessoal. “Como meu par me vê” mostra a leitura inversa. Cada autor edita apenas sua percepção; o par vinculado pode ler. Os registros pertencem ao vínculo atual e não passam a um casal posterior. Incluem humor triste e discussões, com observações livres. O backup preserva a percepção do autor.

## Conversa do casal

A aba Conversa permite texto de até 1500 caracteres, com nome e horário. Retorna as 100 mensagens recentes e atualiza a cada cinco segundos enquanto está aberta. A API verifica o vínculo nas leituras e escritas; o cliente não escolhe outro casal. Um identificador por envio evita duplicação ao repetir após falha de rede. Ao desfazer o vínculo, a conversa fica arquivada e inacessível a novos pares. Encerrar o acesso e apagar dados do app também apaga as mensagens de autoria da pessoa. Esta versão não envia notificações push nem aceita anexos.

## Entre nós +18

Área opcional com autodeclaração de maioridade na sessão, 16 perguntas e uma coleção de 50 desafios fornecidos pelo usuário, organizada em dez categorias com sorteio e opção de pular. Os 14 desafios anteriores mantêm seus índices para preservar registros já salvos. A conclusão exige confirmação de consentimento dos dois; essa confirmação é declarada pela pessoa que registra, não uma verificação independente. Cada pessoa salva uma resposta e um desafio por dia em partição própria do vínculo; o par pode ler, mas não editar. O aviso de compartilhamento vem antes de responder. Não há pontuação ou penalidade por pular. Registros não passam a um novo casal, e o encerramento de acesso remove as respostas da pessoa. O backup geral do diário não inclui as respostas desta área.


## Expansão social e gamificação — outubro de 2026

Migrações aditivas 0005/0006 preservam o diário e os vínculos existentes. Cantinho inclui perfis com recorte JPEG, nomes únicos, privacidade, código permanente de indicação, amizades, bloqueios, feed explícito, comentários, rankings mensal/geral e notificações internas. Novas contas precisam de código válido e declaração de maioridade. Contas preexistentes continuam admitidas.

Indicações: vínculo ao ID retornado pelo provedor, normalização/hash do e-mail e recompensa idempotente de 10 XP no primeiro acesso autenticado. Não há recompensa por clique. Não equivale a verificação de identidade nem elimina fraude com múltiplos e-mails. A confirmação de e-mail ainda depende da configuração externa do Supabase; não foi desativada nesta entrega.

Desafios personalizados de parceiro, conjuntos e sociais usam estados e confirmações no servidor. Seleção diária única por casal, inclusive cartas antigas. XP individual e conjunto usam lançamentos únicos e transações; experiências repetidas não pontuam novamente. Configuração administrativa de valores e estorno preservam trilha de auditoria. Desvinculação impede leitura das atividades privadas do vínculo anterior. Exclusão de dados remove atividades relacionadas e XP pessoal; lançamentos conjuntos e auditoria sem texto íntimo permanecem para integridade histórica. A identidade no provedor externo não é excluída automaticamente; o acesso do app é encerrado por tombstone.

O catálogo entregue contém experiências de conexão não gráficas e permite registros privados personalizados. Não inclui ilustrações ou instruções sexuais explícitas. Notificações são internas, consultadas a cada cinco segundos com o aplicativo aberto; não há Web Push. Compartilhamento social publica somente uma conquista genérica por ação explícita; não há publicação de desafio aberto para adesão pelo feed. Temporadas e animações/notificações específicas de todas as medalhas ficam para uma etapa posterior.

Validação: `node tests/storage.mjs`, `node tests/social-game.mjs`, `node node_modules/typescript/bin/tsc --noEmit`, build de produção. Testes usam serviço real, SQLite e autenticação simulada, com dois casais e amigos; cobrem indicação única, privacidade, concorrência, limite diário, confirmações, pontuação, estorno, bloqueio e regressões. QA em viewport móvel verificou recorte de avatar e navegação sem overflow. Isso não substitui testes em iPhones físicos nem teste de entrega real de e-mails/push.

## Navegação social

O Feed agora é a tela inicial após autenticação. Barra principal: Início, Calendário, Desafios, Conversa e Cantinho. História e registro diário ficam no Calendário; a área +18 permanece acessível em Desafios. Feed conserva publicação explícita, comentários, likes e privacidade. QA móvel com 390px verificou abertura inicial, calendário, desafios, busca e retorno ao Feed, sem overflow horizontal.

## Tela Registrar
Tela dedicada com Meu dia, percepção do par e Nós dois, data, relato e humor. Figurinha salva separadamente na percepção do vínculo atual, selecionada pelo parceiro; não é publicada socialmente. Mantido limite existente de 1500 caracteres. Foto, local, lembrete e privacidade por registro dos mockups ainda não integram esta tela.

## Migração para GitHub e Cloudflare própria

Fonte preservada na branch `develop`; integrar à `main` somente após revisão. Esta cópia ainda contém a integração de build do Sites. O envio ao GitHub não configura nem publica um Worker na conta Cloudflare do proprietário. Consulte `docs/MIGRATION-STATUS.md` antes de configurar build/deploy; é necessário adaptar configuração de hosting e criar bindings reais exclusivos de staging.

Comandos de validação usados no projeto: `node tests/storage.mjs`, `node tests/social-game.mjs`, `node node_modules/typescript/bin/tsc --noEmit`. Instalação no ambiente original: `npm run install:ci`; desenvolvimento: `npm run dev`; build: `npm run build`. Os scripts exigem as ferramentas/runtime descritos em scripts/; validação fora do ambiente original continua pendente.

Use `.env.example` apenas como referência de nomes. Configure os valores reais no ambiente seguro e nunca no Git. As sete migrações SQL em `drizzle/` contêm esquema e configuração mínima, sem exportação de usuários. Para staging, criar banco novo e configurar Auth isolado; o bootstrap das primeiras contas ainda precisa ser implementado.

Encontrar pessoas: layout em cards, filtros Todos/Meus amigos/Novos perfis e busca paginada com permissões existentes. Não há indicadores de localização, idade ou presença online. Verificação visual desta revisão ainda pendente.

## Workers standalone de staging

Guia: [Cloudflare staging](docs/CLOUDFLARE-STAGING.md). Novo entrypoint reutiliza o frontend e APIs atuais sem a infraestrutura de publicação Sites. `pnpm run build:cloudflare` empacota sem publicar; `pnpm run test:cloudflare` verifica o roteamento. O D1 real ainda precisa ser criado e vinculado.
