# Conversa — referências de telas

Atualização sobre o aplicativo existente, seguindo as referências de lista de conversas e conversa romântica em tons pastel.

- Lista unificada de parceiro, amigos e casais, com busca por nome e filtros funcionais.
- Parceiro em destaque, avatares reais autorizados ou iniciais, prévia da última mensagem e horário. Sem usuários, fotos, contadores de não lidas, estado online ou confirmações de leitura fictícios.
- Conversas individuais e entre casais usam o mesmo painel visual do chat do parceiro, sem abrir um modal separado para ler mensagens.
- Interface em rosa/lavanda, cabeçalho do destinatário, corações decorativos, balões de envio/recebimento, separadores de data e compositor responsivo acima da navegação móvel.
- Seletor de emojis e atalhos reais para Desafios e Jogos. Esses atalhos abrem os módulos existentes; não enviam propostas nem iniciam partidas sem confirmação.
- Nova conversa continua sujeita às amizades e à autorização dos participantes já implementadas no servidor.
- Prévias de mensagens são consultadas somente depois da autorização de cada conversa. Conversa individual não é exposta automaticamente ao parceiro.
- Listas e mensagens preservam foco/posição de rolagem nas atualizações por polling. Texto digitado permanece após erro no envio; identificadores continuam impedindo envio duplicado.

O escopo é o layout e a integração das conversas de texto existentes. Chamadas, áudio, fotos, grupos arbitrários e presença online não foram adicionados nem apresentados como funcionais.

Validação: navegador com dados fictícios, desktop e largura de 390px; lista, filtros, conversa do parceiro, conversa individual, envio de mensagem e emojis. Testes de autorização da API incluem proteção da prévia contra leitura pelo parceiro da outra pessoa. Não foram enviados dados fictícios para o ambiente remoto.
