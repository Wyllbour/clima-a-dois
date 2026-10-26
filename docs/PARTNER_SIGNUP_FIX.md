# Cadastro do primeiro par

Convites CLIMA-XXXXXXXX são indicações sociais e continuam exigindo casal completo no emissor. O primeiro par usa o convite de vínculo de dez caracteres, gerado em Conta, vínculo e dados. Esse convite agora autoriza cadastro ou entrada de conta existente, sem exigir que o casal já esteja completo.

A reserva é por identidade do provedor e hash de e-mail; hash do convite é o único valor persistido. A admissão só acontece depois que o serviço valida a sessão e confirmação de e-mail no provedor. O convite deve estar vigente, pertencer a espaço com exatamente um dono e não estar reservado por outra conta. Depois de entrar, a pessoa ainda precisa aceitar o vínculo explicitamente. Não há amizade social nem XP por esse bootstrap. Convites revogados, expirados, consumidos e contas que já possuem vínculo são recusados.

Migração aditiva: 0010_partner_admission.sql. Sem importação de contas antigas e sem alteração de senhas, configuração de confirmação de e-mail ou privilégios administrativos.

O formulário identifica convite de par versus amigo, mantém o convite até a entrada, informa cadastro recebido quando ainda depende de e-mail e mostra confirmação de conta criada quando a sessão e carga do app têm sucesso. Indicação social sem casal recebe instrução específica para gerar um convite de vínculo.

Verificado: storage, social-game e partner-signup; TypeScript dos serviços/schema; sintaxe app/social; empacotamento Wrangler. Testes com identidades sintéticas, sem ler ou alterar status da conta de terceiros e sem criar usuários reais no provedor durante os testes.
