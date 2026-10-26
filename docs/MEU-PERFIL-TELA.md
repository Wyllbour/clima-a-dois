# Cantinho → Meu Perfil

Aplica a referência fornecida em 26/10/2026: título, fundo de corações, avatar com ação de câmera, alteração/remoção de foto, campos em cartões, opções de sexo, salvar e prévia pública.

- Mantém o recorte de foto existente; alterações só são persistidas ao salvar o perfil.
- Nome e usuário usam o serviço existente e a verificação de unicidade. O e-mail é mostrado como somente leitura, vinculado à autenticação; não simula alteração do endereço de login.
- Sexo é opcional: masculino, feminino ou prefiro não informar. A migração `0009_profile_sex.sql` define o padrão `undisclosed` e valida os valores. O campo é retornado somente em `social.me`, nunca em perfis públicos, amigos ou buscas. Clientes antigos que não enviam o campo preservam seu valor.
- Biografia e controles de privacidade ficam em uma seção expansível; foto do casal, conquistas e histórico de XP continuam disponíveis em outra.
- Falha ao salvar preserva os campos e não muda o nome exibido na conta como se tivesse sido salvo.
- Nenhuma configuração de confirmação de e-mail foi alterada; esse ajuste continua pendente de acesso ao painel Supabase.

Validação: cinco suítes existentes (incluindo persistência/validação/privacidade do novo campo), TypeScript, sintaxe JavaScript e build Cloudflare. Prévia local com contas fictícias conferiu edição, persistência após recarga, rejeição de usuário duplicado e abertura do perfil público. A captura `outputs/profile-mobile.png` é dessa prévia; nenhuma alteração foi feita em perfil real durante os testes.
