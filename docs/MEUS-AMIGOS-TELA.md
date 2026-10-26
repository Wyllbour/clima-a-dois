# Meus Amigos

Tela pastel em Cantinho → Meus Amigos, conforme referência. Usa dados autorizados pelo serviço: nome, foto, usuário e XP. Perfis restritos continuam sem os campos privados.

Busca por nome/usuário, sem distinguir acentos ou @ inicial. Filtros Todos, Favoritos e Pendentes com contagens dos registros carregados. Solicitações recebidas/enviadas, autorizações entre casais e bloqueados continuam disponíveis.

Favoritos são privados e independentes para cada lado da amizade, persistidos em D1 pela migração 0011. Somente amizades aceitas podem ser favoritas. Remover/bloquear elimina o registro e seus favoritos. Nenhuma informação de presença ou último acesso é inventada; filtro Online depende de implementação futura de presença.

Validação: testes do serviço cobrem persistência, assimetria, ausência de vazamento em perfil público, rejeição de não amigos e remoção. Prévia local usa exclusivamente contas fictícias.
