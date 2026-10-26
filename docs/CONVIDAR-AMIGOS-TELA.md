# Cantinho → Convidar Amigos

Aplica o visual da referência `Telas/Cantinho/Convide Amigos.png`: cabeçalho, envelope com coração em CSS, cartão do código, quatro ações, indicadores e histórico.

- Código e link vêm da conta conectada e só ficam compartilháveis quando o casal está ativo e completo. A tela explica a condição quando o convite está indisponível; voltar continua disponível.
- Copiar código/link e compartilhamento usam as funções existentes, com validação da conta e do convite antes de executar. WhatsApp abre a mensagem preparada; o app não envia mensagens automaticamente.
- QR Code é gerado no navegador pelo `qrcode-generator` 2.0.4, hospedado no próprio app com a licença MIT. O código e o link não são enviados a serviços de QR Code externos. A imagem é removida ao sair, encerrar sessão ou perder/trocar o convite.
- Indicadores usam a lista de amigos carregada, o total de cadastros válidos e o XP de indicação fornecidos pelo serviço. Histórico apresenta as até 100 indicações concluídas devolvidas pela API, preservando nomes autorizados. Sem fotos, destinatários, pendências ou expirações inventados.
- A recompensa permanece +10 XP individual por cadastro válido, uma vez por pessoa; não se baseia nos valores ilustrativos da referência. Abrir WhatsApp/compartilhamento não é tratado como entrega ou cadastro.
- Nenhuma migração, mudança de autenticação ou configuração de e-mail.

Reprodução do arquivo estático do encoder: `node scripts/vendor-qr.mjs`. Versões do encoder e decoder de teste são fixadas no lockfile. O teste compara o arquivo distribuído com o pacote e verifica que o leitor independente `jsqr` recupera o link completo.

Verificações: seis suítes, TypeScript, sintaxe JavaScript e build Cloudflare. Na prévia móvel com contas fictícias: código, cópia com confirmação, QR, histórico/XP e estado sem casal foram conferidos. Não houve envio de mensagem, compartilhamento externo, operação em conta real ou leitura em aparelho físico. Capturas locais: `outputs/invite-mobile.png` e `outputs/invite-qr.png`.
