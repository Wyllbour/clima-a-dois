# Verdade ou Desafio com garrafa

Implementa o documento fornecido pelo usuário em Privado → Jogos Online → Verdade ou Desafio.

## Dinâmica

- Mesa com posições fixas, avatares com iniciais, presença por conexão à sala e identificação do anfitrião.
- Casal, casal + amigo solteiro e casal + casal amigo. O serviço exige casal anfitrião completo, amizades válidas, consentimento individual e maioridade de todos. Não permite substituir o par por outro convidado.
- O anfitrião inicia e gira primeiro. A vez segue as posições da mesa em sentido horário. O alvo é sorteado no servidor dentre os demais participantes; nunca é o próprio girador.
- A garrafa gira no sentido horário e para com o bico no ângulo do alvo. O resultado persiste, portanto recarregar não repete o sorteio. A animação respeita movimento reduzido.
- Uma intensidade ou mistura de intensidades habilitadas e aceitas antes da partida. Quem gira escolhe a intensidade da rodada dentre as combinadas.
- Resposta em texto pelo alvo, ou recusa seguida de proposta escrita por quem girou. O alvo aceita ou recusa a proposta; após aceite, quem a propôs confirma a conclusão. É possível pausar ou sair.
- Respostas e desafios ficam visíveis apenas aos participantes autorizados da sala. Não há publicação automática no Feed.

## Banco e XP

Banco: 100 perguntas Leve, 100 Romântico, 100 Ousado e 201 +18. O banco inicial veio do MD, completado com uma pergunta romântica e três ousadas. A lista adicional de 100 perguntas +18 enviada pelo usuário foi acrescentada ao final, com correções de digitação, preservando os IDs anteriores. As perguntas não se repetem na intensidade antes de esgotar o banco.

Resposta concluída concede +5 XP ao alvo; desafio confirmado por quem propôs concede +8. Participantes recebem +2 por rodada respondida ou cumprida, incluindo o alvo. Recusar proposta não gera XP nem retira pontos. Mantém o limite existente de 60 XP por pessoa/dia em jogos; não adiciona XP de casal opcional.

## Persistência e sincronização

Novas salas usam configuração e etapa em `cd_play_sessions.content`, eventos com versão e deduplicação existentes, e `cd_truth_rounds` (migração 0012) para histórico por rodada. Transição, histórico e XP são gravados em lote atômico. Salas antigas continuam com a dinâmica anterior.

A sala aberta sincroniza a cada 1,5 segundo; presença é uma conexão recente à própria sala, não presença global no app. Após 20 segundos sem conexão de alguém, pausa. Retomar exige todos conectados e aceitos. A sala expira em uma hora; a pausa expira após dois minutos. Desvincular cancela salas conforme a regra existente. Exclusão pessoal elimina o histórico novo e o conteúdo de salas de verdade de que a pessoa participou.

## Validação

Testes de salas com 2, 3 e 4 participantes, host não ordenado alfabeticamente, ordem fixa, alvo elegível, ângulo horário, intensidade, resposta/recusa/proposta/aceite/confirmação, atores não autorizados, concorrência, deduplicação e limite de XP, presença/reconexão, isolamento, ausência de posts e exclusão pessoal. A prévia visual usa contas fictícias e um parceiro simulado conectado, sem envio de convites a pessoas reais.
