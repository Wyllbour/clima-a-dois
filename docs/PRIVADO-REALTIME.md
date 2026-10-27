# Privado — jogos com salas em tempo real

## Escopo e preservação

O novo hub em `/privado` oferece criar sala, entrar por convite, retomar partida, quatro jogos e histórico. Os catálogos de experiências e atividades estáticas saem da navegação principal do Privado. O arquivo anterior continua disponível para consulta; tabelas antigas, XP, fotos e registros existentes não foram apagados. Feed, calendário, chat e Cantinho mantêm suas funções. As rotas antigas `/+18`, `/nos` e `/jogos` redirecionam preservando a consulta da URL.

Esta entrega destina-se exclusivamente a `develop` e ao app de testes. `main` permanece inalterada. Fotos, vídeos e áudios do chat continuam adiados; o novo motor não usa R2 nem exige contratar um plano pago.

## Auditoria e medidas

Antes: o Verdade ou Desafio usava `public/truth-game.js` com consulta de estado a cada 1,5 segundo, equivalente a até 40 consultas por minuto por participante. O servidor fornecia a pergunta logo após sortear; o cliente escondia o texto durante a animação. O hub ainda apresentava catálogos de atividades estáticas.

Agora: a sala usa WebSocket e uma instância SQLite Durable Object. Não há polling de estado da partida enquanto a conexão está saudável. Pings de transporte a cada 15 segundos recebem resposta automática durante hibernação e não são consultas de estado. Alarmes verificam presença, prazos e fim do giro; somente mudanças lógicas geram atualização. A pergunta é omitida do snapshot antes do fim do giro no servidor.

A auditoria da implementação nova identificou consultas repetidas na validação dos quatro participantes. Essa validação foi reduzida a quatro consultas agrupadas, ou cinco para dois casais, sem carregar perfis completos. O broadcast valida a composição uma vez e verifica as sessões destinatárias. Não há consultas, gravações ou mensagens por quadro de animação.

Uma execução local com identidades sintéticas mediu 56 comandos HTTP autorizados/recusados/repetidos: p50 de 106 ms e p95 de 154 ms. Após o ajuste da sequência de presença, outra execução com 56 amostras mediu p50 de 120 ms e p95 de 539 ms. A diferença reforça a variabilidade da amostra local; nenhuma dessas medidas representa internet, aparelho, FPS ou bateria. O feedback visual é local e o resultado oficial continua dependendo do servidor. Não há baseline temporal medido em aparelhos reais nem promessa de latência fixa ou 120 FPS.

## Módulos e responsabilidades

```mermaid
flowchart TD
  UI[Hub, mesa, animação e rascunhos locais] --> Transport[Transporte: reconexão, seq e eventId]
  Transport --> Worker[Worker: origem, login e sessão HttpOnly]
  Worker --> Access[Validação de casal, amigos e adultos]
  Worker --> Room[Durable Object SQLite por sala]
  Room --> Engine[Motor de turnos, fases e relógio do servidor]
  Engine --> Plugins[Plugins: garrafa, dados, cartas e Eu Nunca]
  Room --> Outbox[Estado e registro pendente atômicos]
  Outbox --> D1[D1: índices, recibos, histórico genérico e XP]
  Room --> Transport
```

- `lib/private-games/engine.ts`: funções comuns de estado inicial, autorização, transição, serialização por participante, próximo turno, conclusão de rodada, temporizadores e recompensas.
- `lib/private-games/plugins.ts`: catálogo e sorteios dos quatro jogos. Plugins de perguntas, cartas e dados reutilizam transporte e regras sociais. Novos protocolos de jogo exigem transições próprias no motor.
- `lib/private-games/access.ts`: valida composição e sessões sem confiar em dados de identidade enviados pelo cliente.
- `lib/private-games-service.ts`: criação, convites, retomada, entrada autenticada e atualização de acesso após alterações de vínculo ou amizade.
- `cloudflare/private-game-room.ts`: fila por sala, estado SQLite, hibernação, presença, sequência, recibos e reconciliação com D1.
- `public/private-games/transport.js`: autenticação pelo mesmo domínio, reconexão exponencial, snapshot, repetição do mesmo comando e descarte de mensagens antigas ou de outra sessão.
- `public/private-games/hub.js` e `games.css`: central e mesa responsivas, garrafa com `requestAnimationFrame(timestamp)`, dados/cartas animados, acessibilidade, modo econômico e medições locais.

## Regras sociais e protocolo

Somente casal ativo de duas pessoas cria salas. Modalidades: casal, casal com amigo solteiro e dois casais com as quatro autorizações de amizade. Todos os convidados precisam ser amigos autorizados dos demais conforme as regras atuais. Todos devem confirmar maioridade e aceitar a intensidade e os combinados. Solteiros participam por convite; não criam sala nem convidam terceiros. O identificador/link não concede acesso a quem não foi selecionado.

Toda ação valida sessão, vínculo, bloqueios, composição, estado, versão e turno. A identidade vem da sessão autenticada, nunca do `actorId` recebido. Antes de iniciar ou continuar, o casal completo e os demais participantes devem estar conectados. Desconexão pausa e preserva a rodada; há até dois minutos para o anfitrião retomar com todos presentes. Desvínculo e revogação de amizade encerram o acesso. Transientes de banco não são interpretados como separação.

O protocolo v1 usa `version`, `roomId`, `eventId`, `seq`, `type`, `serverTime`, `actorId` e `payload`. Mudanças lógicas de presença também avançam a sequência. Reconexão devolve snapshot atual e último `seq`; o cliente repete um comando incerto com o mesmo ID e conteúdo. Reutilizar o ID para outra ação é recusado. A réplica do mesmo comando não sorteia nem concede XP novamente. Os snapshots de recuperação podem repetir a sequência atual.

Eventos incluem sala pronta/iniciada, conexão/desconexão, giro confirmado, pergunta revelada, resposta, proposta/aceite/recusa/confirmação de desafio, próxima rodada, pausa, retomada e término. O servidor determina alvo, assento, início, duração e ângulo final. O bico da garrafa aponta ao assento sorteado; o próximo girador avança no sentido horário. A pergunta só é enviada depois do prazo do giro no servidor. O relógio do celular não autoriza ações antecipadas.

Uma sala dura até quatro horas, tem até quatro participantes e até doze conexões. Há limite de três salas ativas por criador, dez criações por hora e oitenta mensagens lógicas por minuto por conexão. O limite de rodadas/eventos preserva as opções de encerramento e revogação de exposição.

## Integridade, XP e privacidade

O Durable Object grava estado, recibo e intenção de commit em uma transação local antes de atualizar os índices/XP em D1. Falha nessa etapa deixa uma intenção durável para recuperação. A recuperação usa as mesmas chaves idempotentes e só então confirma o resultado. D1 guarda metadados de eventos e resultados genéricos das rodadas; perguntas/respostas ficam no armazenamento privado da sala, sem analytics de terceiros ou logs de conteúdo.

Verdade ou Desafio preserva os valores atuais: resposta concluída +5 XP, desafio confirmado +8 XP e participação +2 XP, sujeitos ao limite individual de 60 XP/dia. Recusa não gera essa recompensa e não impõe punição. Os outros jogos exigem pelo menos cinco rodadas, três minutos e confirmação de todos para o prêmio de conclusão configurado no servidor. As chaves diárias de premiação são as mesmas do motor anterior para impedir prêmio duplicado entre versões.

Clima ao Vivo vem desligado. Só publica eventos genéricos se todos optarem por compartilhar. Nenhuma pergunta, resposta, desafio ou intensidade entra no Feed. Qualquer participante pode retirar o aceite inclusive depois do término. Retirada, bloqueio e desvínculo revogam a visibilidade por marcador; o registro é preservado, sem limpeza destrutiva. Timeline, perfil, API direta e notificações aplicam esse marcador.

## Banco e implantação

Migração aditiva `0016_private_games.sql`: `cd_pg_rooms`, `cd_pg_members`, `cd_pg_events`, `cd_pg_rounds`, `cd_pg_live`, índices e gatilhos de revogação. Sem remoção de tabelas ou dados antigos. A migração Cloudflare `private-games-v1` cria a classe SQLite `PrivateGameRoom`, com binding `PRIVATE_ROOMS`. Não criar namespaces com armazenamento KV legado.

Os tipos e configuração existentes foram preservados; o empacotamento Wrangler valida o binding e a classe. Um marcador de recuperação anterior à migração foi guardado localmente em `outputs/private-games-checkpoint.json`. Não executar restauração ou exclusão de namespace automaticamente: isso pode afetar registros posteriores. A mídia adiada da outra branch ainda usa o nome provisório `0016_chat_media.sql` e deverá ser renumerada quando for retomada.

Referências consultadas em 27/10/2026: [hibernação WebSocket](https://developers.cloudflare.com/durable-objects/examples/websocket-hibernation-server/), [armazenamento SQLite](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), [preços e franquias](https://developers.cloudflare.com/durable-objects/platform/pricing/). Durable Objects SQLite estão disponíveis no plano Free dentro de suas franquias; o uso continua sujeito aos limites do plano existente. Nenhum plano foi alterado e R2 continua desativado.

## Verificação e limites

- 19 suítes automatizadas cobrem as funcionalidades anteriores e os jogos novos. Os testes novos exercitam os quatro plugins e salas de 2/3/4 participantes no runtime real do Cloudflare, com D1, SQLite Durable Object e WebSockets locais.
- Cobertura: origem e usuário adulterados, solteiro criando sala, turnos, alvo/ângulo comum, segredo da pergunta antes do prazo, presença, queda/reentrada, idempotência de XP e ações, respostas reveladas em conjunto, consentimento/revogação, desvínculo e recuperação de commit após falha simulada de D1.
- O transporte testa comando incerto repetido sem mudar ID/conteúdo, eventos atrasados e duplicados, fechamento tardio de socket antigo, recuperação de rejeição, troca de conta e limpeza de temporizadores.
- TypeScript, sintaxe dos scripts e empacotamento Worker sem upload foram conferidos.
- A prévia de navegador usou duas contas fictícias em origens locais distintas: criação, aceite individual, início, giro, mesmo alvo/pergunta e turno correto. Conferência visual em largura de celular. O provedor de autenticação foi simulado; nenhuma conta pessoal participou desses testes.

### Validação física pendente

Ainda não foram testados dois ou quatro aparelhos reais com os logins do Supabase, nem medidos FPS, latência pela internet, consumo de bateria e perda de quadros em iPhone/Android. Esses resultados não foram inventados. Após publicar no app de testes, validar primeiro casal com dois aparelhos; depois casal + solteiro e dois casais em quatro aparelhos. Conferir giro igual, retorno do segundo plano, perda de rede, recusa livre, revogação de exposição e limite de XP. A promoção para produção final depende dessa validação e aprovação do usuário.
