# Bichinho Virtual — primeira versão

Registro da versão inicial já publicada. A expansão aprovada para desenvolvimento está em [BICHINHO-VIRTUAL-V2.md](BICHINHO-VIRTUAL-V2.md) e permanece em revisão, sem autorização de publicação.

## Produto

Em **Diversão → Bichinho virtual**, cada conta escolhe **gatinho ou cachorrinho** e um nome de até 24 caracteres. A escolha entre os dois foi solicitada pelo usuário. O bichinho é pessoal: não exige casal e não compartilha propriedade com parceiro, amigos ou futuros vínculos. A espécie permanece após adoção; nome e decoração são editáveis.

Primeira versão implementada: alimentar, brincar, banho, dormir/acordar; alimentação, alegria, higiene e energia; evolução de filhote a jovem e adulto; três cuidados diários; inventário inicial gratuito (lacinho e bandana), três cenários (jardim, nuvens, fim de tarde), persistência e retomada. Arte vetorial e animações originais criadas no projeto; nenhum código, imagem, som, fonte ou personagem foi importado dos projetos de referência. Sem dependências novas, Phaser, R2 ou WebSockets.

Não inclui nesta versão: moedas, compras, XP do perfil, publicação automática no Feed, visitas de amigos ou bichinho compartilhado. Fazenda/cidade e os demais módulos continuam em desenvolvimento. Moedas, preços, recompensas globais e visitação exigem desenho próprio, não foram presumidos como aprovados.

## Mecânicas desta proposta

Valores são parâmetros do piloto, sujeitos à revisão de produto, sem relação com dinheiro ou XP social:

- Inicial: atributos em 75/100. Por hora, alimentação -3, alegria -2, higiene -2, energia -3.
- Dormindo: energia +18/h, alegria -1/h; alimentação e higiene continuam com o mesmo ritmo.
- Atributos ficam entre 20 e 100: o bichinho não morre nem perde a conta, acessórios ou evolução por ausência.
- Alimentar +28; banho +32 higiene e +5 alegria; brincar +24 alegria, -12 energia e -6 alimentação. Brincar exige energia de pelo menos 35. Cuidados ativos exigem acordar.
- Intervalo de 60 segundos por tipo de cuidado. Alimentação/higiene quase cheias não precisam ser repetidas.
- O primeiro alimentar, brincar e banho de cada dia somam um ponto de cuidado cada. Máximo de três pontos por dia, por conta, no horário de Cuiabá.
- Cada 12 pontos dá um nível; jovem a partir de 12 pontos, adulto a partir de 48. Repetir cuidados no mesmo dia não duplica esse progresso.
- Dormir/acordar e personalizar não dão pontos. Todos os itens iniciais são gratuitos, sem carteira ou saldo.

Tempo e progresso são calculados no servidor pelos timestamps persistidos, inclusive com app fechado. GET não grava nem avança artificialmente o estado. O cliente só anima a cena; não pode enviar saldo, atributos, XP, proprietário ou relógio.

## Dados e segurança

Migração aditiva **0017_virtual_pets.sql**:

- `cd_virtual_pets`: uma linha por `cd_profiles.user_id`, estado, revisão e último evento.
- `cd_pet_commands`: comprovantes de operações por conta/evento, hash dos parâmetros e resposta original.
- Foreign keys com cascade removem o bichinho e seus comprovantes quando o próprio perfil é excluído pelo fluxo existente. Não alteram contas, parceiros, salas ou histórico de outras pessoas.

`GET /api/pet` e `POST /api/pet` usam a autenticação/sessão existente. A conta vem da sessão; não há parâmetro de proprietário, consulta por ID alheio ou visita pública. POST exige origem e JSON, leitura limitada a 2 KiB, opções validadas e limite de 120 comandos novos por hora. Respostas não entram no cache.

Atualização e comprovante são gravados em um único batch D1, com comparação da revisão. Uma segunda tela não pode sobrescrever uma mudança invisível. Repetição idêntica devolve o resultado salvo; reutilizar evento com outros parâmetros gera 409. Concorrência foi exercitada com D1 real no runtime local. Nenhuma garantia depende de `localStorage`.

O navegador mantém apenas a solicitação incerta em memória para permitir repetição após queda de conexão; trocar de conta limpa estado e solicitações. Respostas atrasadas não atravessam contas. A atualização em segundo plano não adota uma revisão nova por trás de um formulário em edição. Sem fila offline que invente sucesso: só a confirmação do servidor atualiza o cuidado.

## Navegação e desempenho

Rota `/diversao/bichinho`, com reload e retorno pelo navegador. Diversão continua selecionada na barra. Retorno da Central de Notificações preserva o bichinho. CSS carregado ao entrar, SVG original, animações de transformação e modo de movimento reduzido. Consulta ao voltar ao app e, enquanto visível, em intervalos de um minuto; sem rede por quadro de animação. Não se promete uma taxa universal de FPS.

## Validação

- 22 grupos de testes: 20 anteriores, engine/serviço do pet e Worker/D1 do pet.
- Testes de espécies, nomes, tempo offline, sono, atributos mínimos, níveis, virada diária em Cuiabá, ausência de XP global e de posts.
- Autenticação, origem, formato/tamanho de payload, acesso entre contas, parceiro sem propriedade, retries, conflitos de revisão, comandos concorrentes e cascade do próprio perfil.
- Edge headless com contas fictícias: adoção de cão/gato, cuidados, resposta perdida após commit com retry sem duplicação, decoração, reload, dormir/acordar, conta solteira/em casal, movimento reduzido, retorno das notificações, larguras 320–1280 e botões de cuidado com pelo menos 44 px. Sem erros JavaScript.
- TypeScript e empacotamento do Worker em dry run. Testes físicos de iPhone PWA/Android e avaliações de longos períodos em uso real continuam pendentes.

Capturas de revisão locais: `outputs/bichinho-adocao-mobile.png`, `outputs/bichinho-mobile.png`, `outputs/bichinho-desktop.png`.

## Publicação pendente

O pedido atual autoriza desenvolver; esta entrega não aplica migração nem faz deploy no ambiente publicado. Antes da publicação autorizada: salvar um ponto de restauração do D1, aplicar a migração 0017 no banco correto, publicar a versão validada e conferir os cuidados com contas de teste autorizadas. A migração não altera tabelas existentes. Para rollback de código, manter as duas novas tabelas e dados; não excluir pets de usuários para reverter o menu.

A prévia remota de PR pode não ter as tabelas novas: ela não substitui o ambiente local isolado e a migração não deve ser executada automaticamente no D1 compartilhado. A demonstração funcional foi feita localmente, com contas fictícias.
