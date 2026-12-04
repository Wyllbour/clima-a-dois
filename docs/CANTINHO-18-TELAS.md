# Conjunto de telas do Cantinho +18

Implementa a navegação e o tema vinho/rosa do mockup `Mockup do Cantinho +18 do Clima a Dois.png` sobre os serviços existentes.

1. Meu +18: menu com catálogo, jogos, desafios, salvos, histórico, configurações e atalhos para Entre nós e conversa do casal.
2. Catálogo: experiências autorizadas do vínculo atual, pesquisa por título/categoria, filtro Kamasutra, dificuldade, favoritos, desejos e realizações. Continua permitindo adicionar conteúdo ao catálogo privado. Nenhuma nova posição ou instrução íntima foi criada.
3. Detalhe: descrição existente, dificuldade, favoritos, desejo e pedido de confirmação. Não atribui XP fictício a uma consulta.
4. Jogos: quatro jogos efetivamente implementados, favoritos, filtros, convites e salas privadas existentes.
5. Desafios: catálogo aprovado com XP real, filtros e formulário de proposta. Aceites e confirmações continuam na lista de propostas com verificação de participantes no servidor.
6. Salvos: favoritos de experiências e jogos da conta, com remoção e abertura do conteúdo. Não inclui uma galeria de fotos ou favoritos de desafios independentes do catálogo.
7. Histórico: atividades confirmadas e partidas concluídas retornadas pelas APIs (até 200 atividades e 30 salas recentes), com filtros e extrato de XP existente. Não apaga registros de auditoria.
8. Configurações: avisos internos persistidos na conta, modo discreto no aparelho (somente preferência de apresentação, chave por usuário), maioridade e acesso ao histórico. Não apresenta bloqueio de capturas, senha adicional ou lembretes agendados como implementados.
9. Lista de conversas: tema vinho ao abrir pelo Cantinho. Mantém os participantes e filtros reais.
10. Conversa: tema vinho, texto e emojis, sem simular áudio, chamadas, presença ou confirmações de leitura.

Arte em gradientes/símbolos; fotografias do mockup não foram reproduzidas. Não há migrações, mudanças de permissões nem dados privados em armazenamento local. Scripts antigos permanecem disponíveis para compatibilidade, mas o HTML novo carrega `adult-suite.js` em lugar de `adult.js`.

Validação: cinco suítes existentes, TypeScript, sintaxe JavaScript e build Cloudflare. Prévia local com contas fictícias confirmou catálogo/detalhe, favorito nos salvos, busca sem resultado, filtros, envio de proposta aprovada, preferências persistidas, registro confirmado no histórico e conversa com texto legível. As capturas em `outputs/suite-*.png` usam exclusivamente dados fictícios. Não houve teste em aparelho físico nem operação em conta real.
