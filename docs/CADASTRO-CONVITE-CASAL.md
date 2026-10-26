# Cadastro pelo convite de casal

O primeiro integrante não conseguia cadastrar seu par: o formulário aceitava apenas indicações sociais, que exigiam um casal completo. Isso criava uma dependência circular.

- O cadastro agora aceita o convite de casal existente, com 10 caracteres, além dos códigos sociais `CLIMA-XXXXXXXX`.
- Links de casal abrem o cadastro com o código preenchido. Após entrar, a tela abre o formulário para aceitar o vínculo. O aceite continua explícito; o cadastro não dá acesso automático aos registros do emissor.
- Uma conta já existente apenas no provedor de autenticação pode entrar pelo novo link e obter a autorização de cadastro depois de autenticar com sua senha. Não é necessário cadastrar de novo se um convite anterior expirou.
- Códigos CLIMA emitidos por quem ainda não completou o casal mostram instrução específica para gerar um convite de casal.
- A migração `0010_partner_signup.sql` registra autorização inicial por identidade autenticada e hash do e-mail, vinculada ao hash do convite/casal. O convite é revalidado antes de admitir uma conta nova. A autorização é removida após a criação do perfil; pendências revogadas/expiradas são limpas pelo agendamento existente.
- Vinculação usa a operação original, com capacidade de duas pessoas e consumo do convite. Convites cancelados, expirados, consumidos ou cujo emissor saiu não autorizam o primeiro acesso. Não há amizade automática ou XP de indicação para o cadastro do par.
- Credenciais e confirmação de e-mail continuam sob controle do provedor existente. Esta correção não muda a configuração de verificação de e-mail.

Validação: sete suítes, TypeScript, sintaxe JavaScript e build Cloudflare. A suíte nova cobre cadastro com e sem sessão imediata, admissão sem vínculo prévio, isolamento antes do aceite, vínculo explícito, revogação/expiração/capacidade, corrida durante cadastro, ausência de XP social e recuperação com novo convite.

Na prévia local com contas fictícias, o navegador validou o convite, cadastrou uma conta e chegou ao formulário de aceite com código preenchido. O teste de clique no diálogo nativo de confirmação foi interrompido por timeout da ferramenta; a vinculação e suas permissões foram verificadas pela suíte de serviço. Nenhuma conta real foi cadastrada ou vinculada durante a validação.
