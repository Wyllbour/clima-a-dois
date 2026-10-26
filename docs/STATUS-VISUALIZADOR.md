# Visualizador imersivo de status

Implementação do documento `clima_a_dois_correcao_visualizacao_status.md` fornecido pelo usuário. Publicação no ambiente de testes existente (`develop` / Worker clima-a-dois).

## Comportamento

- Camada em tela cheia sobre o app, sem painel branco ou bottom sheet. Imagem com `object-fit:contain`, fundo ampliado/desfocado, cabeçalho com autor/avatar/tempo relativo, X e selo discreto. Áreas seguras, retrato, paisagem e movimento reduzido contemplados.
- Usa o elemento nativo de diálogo apenas para foco e camada superior; a apresentação ocupa toda a tela. Fecha pelo X, Escape, lado esquerdo ou gesto vertical para baixo. Lado direito/seta direita busca apenas o próximo status autorizado ainda não visualizado.
- Barras indicam posição na sequência, sem avanço automático e sem possibilidade de voltar às mídias já abertas. Trocar de aba não reinicia o consumo. Há ocultação temporária e revalidação ao retornar.
- A imagem e o fundo são removidos ao fechar. O Feed fica com a rolagem bloqueada, a posição é restaurada e a faixa de status só é atualizada após fechar. O foco volta a um controle disponível da faixa.
- Estado “Já visualizado” permanece na lista enquanto o status está válido. Aprovação de publicação conjunta continua disponível ao parceiro, inclusive se já abriu a própria prévia, sem devolver novamente a foto.
- Há loading e erro explícito após falha de decodificação/timeout. A falha não cria tentativa automática de reabertura.

## Backend e privacidade

- Mantém `cd_story_views` com chave primária `(story_id,user_id)`: uma abertura por conta, independentemente do dispositivo ou token de sessão.
- A reivindicação é atômica, condicionada à existência e validade temporal; após registrá-la, o serviço relê o status e revalida permissão antes de devolver a mídia. Repetições retornam 409 sem imagem.
- A lista e o endpoint de revalidação retornam apenas metadados. Revalidação verifica o consumo, autorização, expiração e exclusão, sem devolver a imagem. O cliente revalida durante a visualização e ao retornar à aba; também encerra no prazo de expiração.
- O cliente novo solicita `includeSeen=1` para mostrar o estado visto; clientes antigos continuam recebendo apenas itens não visualizados, preservando a compatibilidade durante a atualização.
- Mantém a mídia no D1 privado já usado pelo projeto. O JPEG é devolvido somente na resposta autenticada de abertura, com `Cache-Control:no-store`; não há URL pública permanente, novo endpoint de replay ou necessidade de R2 adicional.
- Fotos continuam sendo capturadas pela câmera no fluxo existente; não foi adicionado upload da galeria. Nada é compartilhado automaticamente. Não há promessa de bloqueio de capturas de tela.

## Arquivos e migração

Principais alterações: `public/status-viewer.js`, `public/status-viewer.css`, integração em `public/community.js` e `public/index.html`, autorização/metadados em `lib/community-service.ts`, testes em `tests/status-viewer.mjs` e ajuste dos testes existentes. **Sem migração de banco**: reutiliza a restrição de unicidade existente.

## Verificação

- Dez suítes de testes passaram, incluindo regressões de Feed/Chat/jogos/PWA. TypeScript, sintaxe dos scripts e build Cloudflare conferidos.
- Testes do serviço: duas aberturas simultâneas de tokens da mesma conta produzem 200/409; outro dispositivo da mesma conta continua bloqueado; metadados e erros não contêm mídia; autor não reinicia visualização de destinatário; autoria conjunta/aceite, bloqueio, expiração e exclusão são verificados.
- Prévia com contas e imagem fictícias: tela inteira, progresso 1/2 → 2/2, X, Escape, lado esquerdo, gesto vertical, paisagem, recarga com estado visto e erro de imagem inválida. Uma resposta atrasada em dois segundos verificou o loading. Não houve uso nem publicação da foto pessoal da referência.
- Emulação de viewport móvel no navegador local; não houve teste em aparelhos físicos com Safari/iOS ou Chrome/Android.

Capturas com mídia fictícia: `outputs/status-before.png`, `outputs/status-after.png` e `outputs/status-load-error.png`. Esses arquivos de QA não são publicados como assets do app.
