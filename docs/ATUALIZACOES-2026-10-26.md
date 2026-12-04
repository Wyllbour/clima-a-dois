# Atualizações dos documentos e telas

Implementação sobre `develop` (`370fa50222289e73d954a2bd88fb98bb084140b5`), em branch própria. Não altera a hospedagem anterior, não importa dados e não promove o aplicativo a produção.

## Entregue nesta branch

- **Contas, convites e amizades:** convite de cadastro e solicitação manual exigem casal completo no servidor. Cadastro verificado por indicação cria duas amizades e concede +10 XP somente ao emissor, uma vez. Solicitações para solteiros identificam o casal e compartilham a amizade na aceitação. Entre casais, os quatro autorizam. Ao desvincular, os códigos são rotacionados e solicitações/indicações pendentes são invalidadas; amizades aceitas e XP individual permanecem. Um novo vínculo não recebe amizades anteriores.
- **Privacidade:** desconhecidos encontram nomes individuais, nome do casal e bio, com avatar genérico. APIs omitem foto, XP, nível, código e conquistas. Busca inclui o nome do parceiro. Feed, comentários, rankings e fotos continuam sujeitos à amizade, bloqueios e configuração privada. Remover amizade revoga conversas correspondentes e amizade conjunta.
- **Desafios:** novas ideias seguem moderação anônima, sem identificador do proponente na tabela de sugestões. Administradores editam conteúdo/XP, aprovam, rejeitam ou marcam duplicado. Aprovação publica catálogo e aviso genérico; novidades têm estado por usuário. Proposta de catálogo usa texto e XP do servidor. O formulário antigo encaminha uma ideia nova à análise. O catálogo privado existente e a seleção diária são preservados. Compartilhamento de conquista exige o mesmo comentário autorizado pelos dois parceiros e mostra somente XP agregado e comentário, sem título da atividade.
- **Jogos:** quatro jogos disponíveis: Verdade ou Desafio, Dados do Clima, Cartas do Clima e Eu Nunca. Salas privadas para casal, casal + amigo solteiro e casal + casal; favoritos, busca, lobby, aceite individual, rodadas, turnos, sorteio no servidor, pular/recusar/pausar/sair e recuperação de estado. Amizades, bloqueios, maioridade e vínculos são revalidados. Respostas de Eu Nunca ficam privadas, salvo consentimento prévio para revelação após todos responderem. Sugestão de jogo não publica um jogo executável.
- **Stories:** câmera via `getUserMedia`, revisão/refazer/cancelar, individual ou conjunto com aprovação do parceiro. Uma abertura por conta, registrada atomicamente no servidor antes de entregar a imagem; consumo não depende do aparelho. Expira em 24h; sem botões de download/encaminhamento. Desvincular remove Stories conjuntos. Aviso honesto sobre capturas de tela.
- **Conversas:** mantém o chat original do casal e acrescenta conversas individuais entre amigos e conversas dos quatro integrantes de casais amigos. Cada leitura/envio revalida participantes, amizades e bloqueios; o parceiro não herda leitura das conversas individuais. Envios com identificador idempotente, até 1500 caracteres e 100 mensagens recentes.
- **PWA:** guia por plataforma, prompt nativo quando disponível, prioridade ao contexto instalado/navegador embutido, opção permanente no Cantinho, adiamento de 7 dias, dispensa permanente e armazenamento com fallback. Sem pedido automático de notificações. Service worker intercepta somente três ícones públicos explicitamente versionados, buscando-os sem credenciais. Não intercepta HTML, APIs, mensagens, fotos pessoais ou convites. Rotas `/feed` e `/login` preservam os parâmetros.
- **Visual:** Espaço +18 e Jogos em vinho/rosa, pesquisa de perfis com tema claro e conteúdo restrito, mensagens em tons pastel e ajustes para largura móvel. Não foram copiados nomes, fotos, localização, contadores, presença online, chamadas ou controles fictícios das imagens de referência. Categoria Fantasias não foi adicionada.

## API e dados

Atualização visual adicional: login baseado na referência “Login Romântico em Tons Pastel”, com identidade rosa, corações, formulário em cartão, botões de convite, recuperação e alternância acessível de visibilidade da senha. Entrada permanece por e-mail, conforme o provedor existente; a imagem não introduz suporte fictício a login por nome de usuário. Conferidos no navegador os modos login, cadastro por convite, recuperação e o retorno da senha ao modo oculto ao trocar de fluxo, em desktop e largura de 390px. Empacotamento e sintaxe passaram após a mudança.

Novo endpoint autenticado: `/api/community`, com os mesmos cookies HttpOnly e verificação de origem do aplicativo.

| Área | GET | POST |
|---|---|---|
| Jogos | `home`, `play-room&id=...` | `play-create`, `play-favorite`, `play-heartbeat`, `play-accept`, `play-start`, `play-answer`, `play-next`, `play-pause`, `play-resume`, `play-complete`, `play-decline`, `play-exit` |
| Stories | `stories` (somente metadados) | `story-publish`, `story-consume`, `story-approve`, `story-delete` |
| Sugestões | `catalog`, `moderation` (admin) | `suggest`, `moderate` (admin), `catalog-seen` |
| Mensagens | `chats`, `messages&id=...` | `chat-create`, `chat-send` |

Eventos de jogo usam `version` e `eventId`, com guarda de versão e unicidade dentro da transação D1. Heartbeat/polling a cada 5 segundos; ausência acima de 20 segundos pausa a partida, retorno exige todos presentes e retomada explícita. A pausa expira após 2 minutos; a sala expira após 1 hora. Uma nova rodada nunca continua com um casal incompleto.

XP de jogo: regra administrativa `multiplayer`, padrão 20 individual/20 por casal. Exige pelo menos 5 rodadas, 3 minutos e confirmação final de todos. Chave por jogo/conta/dia impede repetir a recompensa no mesmo dia; teto de 60 XP diário individual e de casal. Não há XP por abrir, convidar ou recusar. O limite de desafio diário permanece separado. Conteúdo inicial é de conexão e carinho; as intensidades não aumentam XP.

Migrações aditivas `0007_social_privacy.sql` e `0008_community.sql`. Aplicar **antes** de disponibilizar os novos arquivos. SQL inclui gatilhos de revogação/controle de concorrência, que devem ser preservados em futuras migrações geradas pelo Drizzle. O schema TypeScript acompanha as novas tabelas; os gatilhos são mantidos no SQL.

Stories usam JPEG pequeno no D1 privado já existente, servido diretamente pela API autenticada após consumo atômico. Não existe URL pública de mídia, nem dependência de bucket externo ou de URL assinada reutilizável. Essa é uma adaptação à arquitetura atual; migrar para R2 privado requer implementação e teste próprios antes de ampliar tamanho/volume. Cron horário remove imagens e registros de consumo expirados; consultas também negam expiração imediatamente. Limpeza física por listagem é um fallback.

## Validação e limites

`pnpm test` executa SQLite real em memória e provedor Auth simulado: armazenamento, social/desafios, comunidade, Worker e PWA. Inclui consumo concorrente de Story, privacidade por API, consentimento, revogação, turnos, reconexão, XP sem duplicação, moderação, conteúdo aprovado e publicação bilateral. Também passaram TypeScript, checagem de sintaxe dos scripts e empacotamento Cloudflare sem publicação. As nove migrações foram aplicadas com sucesso também pelo Wrangler no emulador local de D1.

Prévia visual local com dados fictícios conferida em desktop e largura de 390px. Essa conferência não equivale a teste em iPhone físico, câmera real, entrega de e-mail, instalação iOS/Android real ou autenticação Supabase real. Não usar a prévia com autenticação simulada como implantação.

**Ainda requer validação antes de liberar pessoas reais:** Supabase Auth isolado e bootstrap seguro já identificados no handoff; aplicar migrações no D1 de teste; verificar os fluxos novos contra esse ambiente; câmera/instalação/reconexão em dispositivos físicos. Não foi feito deploy desta branch nem executadas migrações remotas durante a implementação. A promoção para produção exige aprovação expressa.

Jogos adicionais (Roleta, Quiz, Quem Conhece Melhor, Escolha Um), catálogo íntimo ampliado, mídia/áudio/chamadas de chat, presença online e demais controles ilustrativos não foram apresentados como disponíveis. Sincronização é por polling, sem promessa de WebSocket ou latência instantânea. Imagens são referências visuais, não prova de recursos existentes.

## Referências técnicas verificadas

- [Transações com D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [Boas práticas de Workers](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
- [Disponibilidade e uso de beforeinstallprompt](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event)
