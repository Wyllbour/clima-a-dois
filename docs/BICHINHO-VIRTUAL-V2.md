# Bichinho Virtual — expansão em revisão

Referência: `CLIMA_A_DOIS_MD_BICHINHO_VIRTUAL.md`, 27/10/2026. O usuário aprovou implementar a expansão **sem publicar até aprovação posterior**. Esta entrega não aplica migrações remotas, não integra a branch de deploy e não altera o admin, Chat, regras adultas ou relações sociais.

## Entrega da Fase 1

- Adoção única entre gato, cachorro, coelho e raposa, com três variações de cor e nome de 2–20 caracteres. Um pet pessoal por conta, com ou sem casal.
- Quarto com quatro atributos, alimentação, brincadeira, banho, dormir e acordar. Decaimento limitado a 12 horas por retorno/ação persistida; valores entre 0 e 100; sem saúde, dano, morte ou perda por ausência.
- ClimaCoins exclusivas do módulo e XP próprio. Loja, inventário, itens equipáveis, duas missões diárias, conquista de três dias de cuidados e bônus diário explícito.
- Memória com seis pares: baralho privado no servidor, viradas verificadas, retomada de partida por 30 minutos e até cinco partidas premiadas por dia.
- Feedback de carregamento, erro e offline; somente prévia em memória sem conexão, sem simular compras ou ganhos. Movimento reduzido pelo sistema ou por preferência local não sensível. Sem áudio, arquivos de mídia ou novo service worker.
- Módulo, ilustrações e painéis carregados ao entrar no bichinho; arte SVG original, sem bibliotecas novas, worker adicional ou rede por quadro de animação.

Visitas/presentes e Pegar Objetos pertencem à fase 1.1 e não foram ativados. O texto informa essa pendência, sem controles que finjam operar. Personalização já existente continua disponível; não foi necessário adiar cenários que já funcionavam na primeira versão.

## Catálogo e regras versionadas

`lib/pet-catalog.ts` contém as regras V2, espécies, cores, itens e missões. São os parâmetros do piloto, sujeitos à revisão antes da publicação:

| Regra | Valor |
| --- | --- |
| Atributos ao adotar | 80/100 |
| Decaimento por hora acordado | Saciedade -2, energia -1, higiene -1, alegria -1,5 |
| Limite por ausência | 12 horas; tempo adicional é descartado ao persistir o retorno |
| Sono | Energia +18/h; decaimento dos demais atributos pela metade |
| Alimentar | +20 saciedade; consome uma porção. Sem gasto se já cheia |
| Recuperação | Se saciedade <40 e estoque vazio, alimentação gratuita; descanso e banho gratuitos |
| Estoque diário | Pelo menos 3 porções; não acumula mais 3 sobre estoque já maior |
| Brincar | +18 alegria, -8 energia, -5 saciedade; energia mínima 10 |
| Banho | +25 higiene |
| Intervalo por cuidado | 60 segundos, por relógio do servidor |
| XP de cuidado | 10 pelo primeiro cuidado de cada tipo no dia; no máximo 30/dia |
| Boas-vindas | 50 moedas, uma vez |
| Mimo diário | 10 moedas, resgate explícito uma vez ao dia |
| Memória | 5 moedas e 5 XP nas primeiras 5 vitórias diárias; demais partidas sem recompensa |
| Jovem | 150 XP, 3 dias distintos e conhecer os três tipos de cuidados |
| Adulto | 500 XP, 10 dias distintos e conhecer os três tipos de cuidados |

Missões: alimentar uma vez (5 moedas/5 XP); brincar duas vezes com intervalo válido (8/8); cuidar em três dias diferentes (20/15, uma vez). Dia definido pelo servidor em `America/Cuiaba`.

Loja: porção 5 moedas, laço 15, bandana 20, chapéu 35, cenário de nuvens 40, fim de tarde 40. Quantidade de alimento comprado limitada a 20 porções guardadas. Itens cosméticos são únicos. Não há carteira unificada, pagamento real, saque, transferência, aposta, XP social ou publicação no Feed.

## Preservação da primeira versão

Mantêm-se `cd_virtual_pets`, proprietário, espécie, nome, `carePoints`, datas e atributos persistidos. O JSON antigo não é reescrito pela migração nem por uma leitura. Na primeira ação válida, ele é convertido para V2:

- nomes antigos de 1–24 caracteres podem ser mantidos; renomear segue a regra nova;
- acessórios e cenários gratuitos da versão anterior permanecem no inventário;
- cada ponto de cuidado anterior corresponde a 10 XP próprios, sem crédito no perfil social;
- a maior fase antiga é mantida como piso. Não se inventa histórico de dias: se havia cuidados, começa com um dia reconhecido;
- o bônus inicial de 50 moedas é registrado uma vez no ledger. GET exibe a mesma normalização, sem gravar ou dar um segundo bônus;
- fases alcançadas são persistidas como piso, protegendo contra regressão quando os parâmetros forem revistos.

`lib/pet-engine.ts` conserva as regras antigas para leitura/testes de compatibilidade; o serviço chama o motor V2. Isso não significa que o catálogo novo esteja ativo no app publicado antes do deploy.

## Banco e atomicidade

Migração proposta `0018_pet_economy.sql`, **não aplicada remotamente**:

1. acrescenta `last_hash` à tabela real de pets;
2. cria `cd_pet_wallet_ledger` com autor, operação, motivo, valor e saldo resultante;
3. registra 50 moedas de boas-vindas para cada pet anterior na tabela nova, sem modificar o JSON ou dados de outros módulos.

Cada mutação usa um único batch D1: comparação de revisão, atualização do pet/inventário/progresso, entradas do ledger e comprovante de idempotência. Débitos são validados antes da gravação. Escritas derivadas exigem proprietário, última operação, revisão **e hash** exatos; uma tentativa concorrente com o mesmo ID e outros parâmetros não pode deixar saldo e ledger divergentes.

Evento idêntico devolve a resposta original. O serviço confere novamente o comprovante se uma operação concorrente terminou entre a primeira leitura e a leitura do pet. Falha no ledger desfaz saldo, estoque e comprovante juntos. Ledger não é apagado no uso normal; encerramento do próprio perfil mantém o cascade existente somente para os dados desse proprietário.

Antes de publicar: conferir migrations atuais, registrar bookmark de restauração D1, revisar/aplicar 0018 no banco do binding DB, registrar a migration e só então implantar o commit validado. Não reexecutar SQL parcial às cegas. Para rollback, preservar tabelas e dados; não apagar inventário ou ledger. Bichinhos novos não devem ser abertos em um cliente anterior sem suporte às novas espécies.

## API e proteção

O prefixo sugerido pelo MD foi adaptado à estrutura real: `GET/POST /api/pet`, sessão e CSRF existentes. Não há novo login. GET agrega catálogo, estado, missões, cartas visíveis e até 20 movimentos da própria carteira.

Ações: `adopt`, `customize`, `feed`, `play`, `clean`, `sleep`, `wake`, `daily-bonus`, `purchase`, `claim-quest`, `memory-start`, `memory-flip`. IDs, preços, saldo, XP, pontuação, relógio e proprietário não são aceitos do cliente. O corpo é limitado a 2 KiB; comandos novos têm teto de 600/h por usuário e, com o cabeçalho confiável da Cloudflare, 1000/min por IP hashado. IP bruto não é gravado na chave do limite.

Memória não recebe `finish` nem pontuação declarada. O servidor guarda o baralho e verifica pares, sequência, 300 ms entre viradas, validade e término. Um par errado fica visível por 1,2 s. Só cartas abertas/encontradas saem na resposta; o baralho bruto não aparece no snapshot nem no recibo. Não há recompensa por rapidez; controles são botões com toque, Tab e Enter.

## Validação e limites

24 grupos de testes aprovados, incluindo os anteriores. Testes novos verificam cap de ausência, quatro espécies/cores, nomes legados, evolução e diversidade, saldo/estoque, missões, bônus diário, relógio e payload não confiáveis, baralho privado, limite de cinco vitórias e proprietário.

Worker/D1 local testam compras concorrentes, mesmo ID com payloads distintos, conservação entre saldo e soma do ledger, falha sintética no ledger com rollback e retry, recompensa final e repetição. O navegador local foi exercitado com contas fictícias: adoção das quatro espécies, compra/equipamento, bônus/missão, Memória resolvido usando somente cartas visíveis, retomada, offline, movimento reduzido, larguras 320–1280 sem overflow e alvos de toque. Capturas em `outputs/bichinho-v2-*.png`.

TypeScript e empacotamento local do Worker aprovados. Testes físicos em iPhone PWA/Android, leitores de tela reais e uso prolongado em dois aparelhos continuam pendentes. Não se afirma que a prévia remota sem a migração do banco seja uma demonstração funcional da carteira.

Referências e licenças: `THIRD_PARTY_NOTICES.md`. Não houve importação dos repositórios sugeridos.
