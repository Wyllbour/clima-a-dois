# Universo — Fase A

Referência: `clima_a_dois_migracao_privado_para_universo.md`. Aplicativo principal `Wyllbour/clima-a-dois`; o admin não foi alterado. A implementação começou sem autorização de deploy; o usuário autorizou a publicação posteriormente nesta conversa.

## Entrega

Barra global com exatamente **Feed | Diversão | Calendário | Universo | Chat | Cantinho**. Universo tem cards responsivos de Descobrir Pessoas (reutiliza a busca social existente), Conexões / Matches, Comunidades, Eventos e Privada 18+. Recursos futuros são texto de estado, sem botões que simulem operações inexistentes. A busca preserva os controles e limites de amizade existentes; o hub não exige casal nem inscreve usuários em encontros.

Diversão recebe a estrutura para bichinho, fazenda, cidade e minijogos, todos em desenvolvimento. Nenhum jogo novo foi importado ou implementado. O catálogo antigo mistura intensidades e ainda não é um catálogo geral revisado: não foi movido automaticamente para Diversão. Não houve mudança das regras de composição, turnos ou XP dos motores de jogo.

## Inventário e destino

| Existente | Tratamento nesta entrega | Destino previsto |
| --- | --- | --- |
| Menu Privado e links `/privado`, `/nos`, `/+18`, `/jogos` | Removidos da barra; redirecionamento preserva query, inclusive `sala` | Universo / tela de transição |
| Busca de pessoas | Reutilizada com ACL atual | Universo → Descobrir Pessoas |
| Verdade ou Desafio, Dados, Cartas, Eu Nunca | Código, perguntas, tabelas, XP e histórico preservados; acesso suspenso na Fase A | Adultos em Privada 18+; eventual versão geral depende de revisão explícita |
| Experiências, desafios e registros íntimos antigos | Preservados no banco; não retornados em APIs gerais nesta fase | Privada 18+, após idade, identidade e revisão |
| Feed, Stories, Chat texto, Cantinho, convites e figurinhas | Mantidos | Mesmas áreas |
| XP individual / casal | Resumo numérico separado do catálogo íntimo | Cantinho; sem recrédito ou recálculo |
| Posts automáticos `private-live:*` e `activity-share:*` | Ocultos de Feed, perfil e leitura por ID; linhas preservadas | Revisar contexto antes de qualquer republicação |
| Bichinho, fazenda, cidade e minijogos | Cards em desenvolvimento | Diversão |
| Matches, comunidades e eventos | Cards em desenvolvimento | Fases B/C |
| Fantasias | Fora das categorias | Não reintroduzido |

## Fechamento no servidor

`universo_privada_18_enabled=false` permanece configurado. A Fase A não contém nenhum caminho de ativação: mudar só essa flag para true também não libera a área. `GET /api/universo` autenticado informa `not_verified`, sem usar autodeclaração, nome, foto, casal ou preferências antigas como prova.

O namespace `/api/universo/privada-18/*` responde 403. Os acessos antigos de jogos em tempo real, jogos legados, catálogos, sugestões e registros íntimos também são negados. A leitura geral de calendário não inclui os registros `intimacy`; figurinhas, percepções e registros comuns continuam com suas permissões atuais. O resumo de XP só devolve totais e níveis. Arquivos estáticos com o catálogo adulto antigo deixam de ser carregados e são negados pelo Worker, inclusive nomes codificados na URL.

As sessões dos Durable Objects passam pela mesma trava ao autorizar snapshot, comando e broadcast; não se pode reutilizar socket antigo para obter conteúdo. Não se apagam salas para bloquear acesso. Eventos legados não são projetados no Feed. Notificações antigas de partidas/atividades abrem a tela de transição, sem abrir sala ou revelar seu conteúdo.

`universo_phase_a` assume **true quando ausente** e é true na configuração publicada. O valor explícito false existe para executar os testes de regressão do motor anterior, preservado como código. Não deve ser aplicado ao ambiente publicado: ele restaura comportamentos anteriores sem a nova proteção. Não é um recurso de verificação de idade. Um rollback deve ser planejado e revisado com essa limitação.

## Rotas e dados

Novos caminhos: `/universo`, `/universo/privada-18`, `/diversao`, `/calendario`, `/chat`, `/cantinho`. Atualização de página e histórico do navegador preservam a área. A Central de Notificações mantém sua própria rota e retorno.

**Nenhuma migração de banco é necessária nesta fase.** Nenhuma tabela foi apagada, renomeada ou copiada. Nenhum perfil adulto, documento de identidade, provedor de idade, R2, moeda, upload ou chamada foi criado. A flag fechada não demonstra que a futura área está pronta ou juridicamente aprovada.

Proposta aditiva para fases seguintes, ainda não executada: classificações de conteúdo por escopo, atestados de maioridade com expiração/revogação, perfil pseudônimo opt-in e trilha de consentimentos separada. As rotas adultas só poderão ganhar implementação após provedor, permissões, termos, denúncia e moderação revisados. Nenhum amigo, foto ou vínculo será copiado automaticamente.

## Validação

- Suíte completa de regressão e nova suíte Universo; os testes legados explicitam o ambiente anterior, enquanto a nova suíte verifica o fechamento por padrão e as flags reais da configuração.
- Novas verificações: conta solteira e em casal, negação com autodeclaração e com flag adulta true, leitura/escrita legada negada, registros íntimos preservados mas omitidos, calendário e XP preservados, busca existente, ausência de projeções antigas no Feed, links antigos e notificações.
- TypeScript sem erros e empacotamento local do Worker, sem envio durante o dry run.
- Navegador Edge headless com contas fictícias: menu, busca, estados fechados, reload, links de salas antigos, retorno da Central; larguras 320/360/390/412/768/1280, sem overflow, botões com altura de pelo menos 44 px e sem erros JavaScript.
- A simulação de tela móvel não substitui testes físicos de iPhone PWA e Android; esses continuam pendentes.

Capturas locais de conferência ficam em `outputs/universo-mobile.png` e `outputs/universo-desktop.png` (não versionadas).
