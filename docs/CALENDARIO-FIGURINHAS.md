# Calendário de figurinhas

Implementa a referência e as regras de `clima_a_dois_calendario_figurinhas.md` fornecidas pelo usuário.

- A tela Calendário e o botão Registrar abrem o registro de hoje sobre o parceiro, sem texto livre. Há 16 opções; até 3 podem ser escolhidas, com 8 visíveis inicialmente e as demais em “Mais figurinhas”.
- Um registro por autor, casal e data. O autor pode substituí-lo até o final do mesmo dia em America/Campo_Grande. Após meia-noite, o serviço rejeita alterações retroativas e futuras, exclusões e importações que tentem reescrever esse histórico.
- Mês com duas linhas de mini reações por dia e resumo separado por autor com horário. Hoje, navegação mensal e edição do registro atual estão disponíveis.
- Dados novos usam `cd_entries` com owner `stickers:<casal>:<autor>`, sem alteração de esquema. O serviço deriva o parceiro do vínculo atual, verifica a participação no momento da escrita e exige a versão lida para evitar sobrescrever outro aparelho.
- Desvincular revoga a leitura desses registros; novo casal começa um calendário separado. Apagar dados pessoais remove também as figurinhas do autor.
- Registros anteriores permanecem no arquivo do diário e no backup. O backup exporta também as figurinhas; a importação existente continua destinada ao diário antigo, sem reabrir datas bloqueadas das figurinhas.
- O feed social e os demais recursos mantêm seus destinos atuais.

Validação: testes de limites e formato, autoria, versão, UTC versus horário de MS, virada do dia, desvinculação, troca de parceiro e exclusão pessoal. Prévia local usa contas fictícias para seleção, salvamento, edição e leitura dos dois lados.
