# Convites, sessão persistente e notificações — ambiente de testes

## Mudanças

- Convites pessoais funcionam com ou sem parceiro. Cadastro concluído gera 5 XP para quem está sem casal completo e 10 XP para quem está com casal completo naquele momento. A recompensa individual `invitation_verified`, o vínculo e o convite utilizado ficam congelados na transação; não há crédito retroativo ou para o parceiro. A identidade e a confirmação continuam sob controle do Supabase; não foi ativado envio de e-mail nem exigida confirmação adicional durante os testes.
- Código pessoal permanece após desvincular o casal, tem validade de 180 dias e pode ser substituído na tela Convidar amigos. Códigos anteriores permanecem válidos até vencerem ou serem revogados. Convite para vincular parceiro continua separado e é encerrado com o vínculo. Solteiros continuam sem solicitar amizade pela busca. Amizades antigas não são propagadas a um parceiro futuro.
- Recuperação silenciosa de sessão antes de mostrar o login, coordenação entre abas com Web Locks e tratamento de falha temporária sem limpar a tela. Tokens Supabase ficam exclusivamente em cookies HttpOnly, Secure, SameSite=Lax. Registro de aparelho contém somente identificador derivado e metadados; 30 dias de inatividade e 90 dias de limite absoluto. Logout revoga apenas esse aparelho, remove seu push e encerra a sessão local no provedor. Alterar senha ou encerrar conta revoga os aparelhos registrados. Cookies antigos são atualizados na próxima renovação. Logs de renovação registram resultado, sem tokens ou dados pessoais.
- Push Web padrão RFC8291/RFC8292, criptografia `aes128gcm` pela biblioteca fixada `@block65/webcrypto-web-push@2.0.0`. Assinatura protegida com AES-GCM no banco, associada à conta e à sessão de aparelho; chaves privadas apenas em segredos do Worker. A carga transporta somente um identificador opaco de entrega. O Service Worker verifica de novo a conta e a autorização antes de exibir conteúdo; não guarda mensagens, fotos, tokens ou respostas privadas em cache.
- Mensagens do casal e conversas de amigos/casais geram eventos transacionais. Convites, XP, desafios e turnos usam a mesma fila. Permissões, bloqueios, vínculo e participação são revalidados. Notificações de mensagens são agrupadas, sem avisar ao remetente; conversa aberta, conversa silenciada, horário silencioso e categorias desativadas suprimem o aviso. Calendário é opcional e desligado inicialmente. Perguntas, respostas de partidas, imagens e URLs privadas não entram na carga. Prévia de texto depende de opção explícita.
- Um envio aceito pelo serviço de push não é confirmação de recebimento. A fila tem deduplicação por evento/aparelho, até três tentativas, expiração de cinco minutos e remoção de assinaturas 404/410. Execução após ações e recuperação por agendamento a cada minuto; o aviso pode demorar. Sem promessa de entrega imediata ou garantida.
- Configurações → Notificações no aparelho permite ativar/desativar, testar, escolher categorias, prévia, som/vibração com app aberto e silêncio local. Cada conversa tem controle de silêncio. Permissão do sistema só é pedida no botão de ativação. Som em primeiro plano requer interação e áudio liberado; vibração é oferecida apenas onde disponível. Fora do app, som/vibração são governados pelo aparelho.

## Migrações e segredos

Aplicar `0013_personal_invitations_sessions.sql` e `0014_push.sql` ao D1 de testes antes do novo Worker. Foram preservados os registros existentes e os motivos de XP antigos. O checkpoint do D1 anterior à alteração fica em `backups/`, ignorado pelo Git; Time Travel é ponto de recuperação, não um dump independente.

Segredos necessários: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `PUSH_ENCRYPTION_KEY`. Os segredos existentes de Supabase permanecem. Valores não entram no repositório, no frontend, em logs ou neste documento. Publicar somente a chave VAPID pública autenticada é necessário para a assinatura do navegador. Preservar a chave AES e VAPID na rotação de versões: trocar VAPID exige nova assinatura; trocar AES sem migração impede ler assinaturas anteriores.

O ambiente é o Worker existente `clima-a-dois`, D1 `clima-a-dois-staging`, a partir de `develop`. `main` permanece sem promoção.

## Validação automatizada e visual

- `pnpm test`: regressões de acesso, CSRF, cookies, calendário, chat, feed/status, vínculo, experiências e partidas; nova suíte de convites, sessões e push.
- A nova suíte cobre crédito único de 5/10 XP, vínculo no resgate, preservação do código e amizade, revogação, duas sessões independentes, renovação, falha do provedor, retirada indevida do cookie de aparelho, sessão encerrada e limite absoluto.
- Push exercitado com WebCrypto real e serviço de transporte simulado: uma implementação independente descriptografa o registro RFC8291 e confirma que há apenas identificador opaco. Verifica deduplicação, agrupamento, prévia opcional, bloqueios, categorias, conversa ativa, silêncio, assinatura 410 e logout com envio pendente. Isso não substitui teste físico de entrega.
- TypeScript, sintaxe dos scripts e compilação de teste do Worker. Prévia local de 390×844 com contas fictícias conferiu acesso às Configurações e salvamento das preferências; sem conceder permissão de notificações do sistema.

## Testes físicos pendentes — iPhone e Android

1. Abra a versão de testes. No iPhone com iOS 16.4+, adicione à Tela de Início pelo Safari e abra pelo ícone. No Android, abra o PWA instalado ou navegador compatível.
2. Entre, feche completamente e reabra. Deve recuperar a sessão sem solicitar senha. Repita após atualizar a página e em duas abas. Offline deve informar falta de conexão.
3. Em Cantinho → Configurações → Notificações no aparelho, toque em Ativar e conceda a permissão pessoalmente. Toque em Testar; confira primeiro o aviso com app aberto e depois com o app em segundo plano. Registre aparelho, versão do sistema/navegador e resultado.
4. Envie uma mensagem pela outra conta: testar app fechado, aberto fora da conversa e aberto na conversa. Verificar silêncio por conversa/horário, prévia desligada, som liberado após toque e limitações do sistema. Não esperar vibração em aparelhos sem suporte.
5. Toque no aviso: deve abrir o módulo autorizado. Faça logout e verifique que mensagens seguintes não notificam a conta encerrada naquele aparelho. A outra sessão deve continuar. Entre com outra conta no mesmo aparelho e confira ausência de avisos ou dados da anterior.
6. Testar convite de solteiro/casal e XP uma vez; alteração de vínculo antes de concluir cadastro; senha e revogação de sessão.

**Não promover a produção antes desses resultados reais.** Usuário informou disponibilidade de iPhone e Android; entrega física, modos Foco/silencioso e reabertura do PWA nesses aparelhos ainda precisam ser confirmados.

## Reversão

Para interromper push sem alterar dados: remover o cron por minuto e desativar as categorias; uma versão sem os segredos VAPID também não despacha. Reverter o Worker por versão preserva as tabelas adicionais. A versão antiga não deve criar novos cadastros/convites enquanto a nova regra estiver em reversão, pois a política antiga bloqueia solteiros e pressupõe recompensa fixa. Reativar a versão corrigida é preferível a apagar tabelas/XP. Usar o checkpoint D1 somente em recuperação coordenada: restaurá-lo também desfaz registros legítimos posteriores. Não executar restauração automaticamente.

## Referências

- [Sessões Supabase](https://supabase.com/docs/guides/auth/sessions)
- [Web Push no iPhone/iPad — WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [Biblioteca WebCrypto Web Push](https://github.com/block65/webcrypto-web-push)

## Correção após o primeiro teste de iPhone

O primeiro teste físico ficou na central, sem envio ao aparelho. O runtime Cloudflare rejeita `fetch(..., { redirect: "error" })` antes da chamada externa. Os testes Node anteriores não reproduziam essa restrição. O envio agora usa `redirect: "manual"`; respostas de redirecionamento são rejeitadas sem seguir outra origem. Uma nova suíte executa o serviço real no workerd/Miniflare, verifica criptografia e aceitação 201 com destinatário fictício, deduplicação e ausência de redirecionamento. Um teste com endpoint fictício da Apple também confirmou que o pedido passa a alcançar o serviço (400 esperado para a assinatura fictícia), em vez de lançar a exceção local. Logs futuros incluem apenas o código HTTP ou nome da exceção, sem assinatura, endereço do aparelho ou credenciais. O recebimento físico continua sujeito a novo teste do usuário.
