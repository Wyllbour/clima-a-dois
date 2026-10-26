# Conta, vínculo e dados em Meu Perfil

Remove o botão de configurações e o bloco de conta da página principal do Cantinho. O bloco existente passa a ficar dentro de **Meu Perfil → Conta, vínculo e dados**, preservando vínculo, convites, backup, sair e encerramento de acesso.

O formulário antigo de nome e o cabeçalho repetido de nome/e-mail ficam ocultos; a edição ocorre no formulário principal de Meu Perfil. Os identificadores internos são preservados para compatibilidade com os controles existentes. Gerenciar vínculo passa a abrir Meu Perfil diretamente na seção correta; o convite recebido e a geração de novo convite também chegam a essa seção.

Adiciona a ação de criação/convite nessa seção quando ainda não há espaço de casal, para que a reorganização não esconda a vinculação inicial.

Verificação em prévia local com contas fictícias: bloco ausente no Cantinho, presente em Meu Perfil, nome sem formulário duplicado e geração de convite concluída sem sair da seção. Sintaxe dos scripts e build Cloudflare verificados. Nenhuma alteração de banco, autenticação ou conta real.
