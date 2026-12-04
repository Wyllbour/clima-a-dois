# Migração GitHub / Cloudflare — preparação

> Atualização 26/10/2026: as seções abaixo registram a preparação inicial. O handoff confirmou posteriormente o Worker de teste e o D1 com binding `DB`. Esta branch adiciona duas migrações e recursos sociais/PWA descritos em [ATUALIZACOES-2026-10-26.md](ATUALIZACOES-2026-10-26.md). Não considerar os bloqueios históricos abaixo como diagnóstico vivo. Auth isolado, bootstrap e validação remota continuam pendentes.

## Inspeção
Origem: `/workspace/sites/clima-a-dois`. Destino GitHub verificado: `Wyllbour/clima-a-dois`, privado. Migração do código preparada em develop para revisão; não integra produção automaticamente.

Stack: HTML/CSS/JS em public/, Vinext 1 beta e Vite 8, Worker HTTP, D1/SQLite com sete migrações Drizzle (0000–0006), autenticação Supabase por cookies HttpOnly. Chat e notificações usam polling; não exigem processo persistente ou WebSocket. Fotos JPEG recortadas são armazenadas no D1; R2 e URLs temporárias não estão implementados.

Variáveis da aplicação: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY. Nenhuma service_role é necessária no app. Não reutilizar o projeto Auth de produção silenciosamente: D1 vazio não isola identidades do Supabase. Configurar projeto Auth de staging e callbacks exatos.

Build atual: helper Sites `build-site.mjs`, que executa o build Vinext. O vite.config.ts contém integração Sites e bindings gerados. Foi adicionado o entrypoint standalone cloudflare/worker.ts, que reutiliza as APIs e frontend existentes. O empacotamento usa wrangler.staging.json e build:cloudflare. O binding D1 ainda precisa do ID real; a configuração começa sem banco. Ver docs/CLOUDFLARE-STAGING.md. Não executar deploy antes de configurar o staging real.

## Bloqueios
O painel Cloudflare acessível ao executor está sem autenticação. Não existe integração Cloudflare disponível entre os conectores encontrados. A sessão do navegador remoto não equivale ao Chrome autenticado no computador do proprietário.

## Diferenças entre implementação e especificação recebida
- Convites não exigem hoje que o emissor tenha parceiro confirmado; amizade automática é com o emissor, não com ambos.
- Usuários sem parceiro podem enviar solicitações atualmente.
- Perfil público pode mostrar foto e XP para desconhecidos conforme visibilidade atual; política nova exige restringir.
- Feed permite texto livre autorizado; não está limitado a desafios concluídos com XP.
- Stories, visualização única, câmera e jogos multiplayer não existem.
- Chat disponível somente entre parceiros; sem mensagens sociais/grupos.
- Não há bootstrap para primeiro cadastro em D1 totalmente vazio. Cadastro exige indicação, então é necessário procedimento seguro fora da interface pública para as primeiras contas e administrador.
- Notificações externas/push não implementadas.

Essas diferenças impedem declarar staging validado segundo o documento. Nenhum banco foi criado, importado ou alterado nesta preparação. Nenhuma produção foi publicada.

## Continuação
1. Autenticar a conta Cloudflare no navegador da execução.
2. Preparar branch develop privada com fonte sanitizada e build independente de Sites; manter produção atual.
3. Criar Worker/D1 exclusivos de staging, aplicar somente esquema/configuração mínima e configurar Auth separado.
4. Implementar regras pendentes, bootstrap e proteção de imagens antes de testes completos.
5. Validar staging com dois casais de teste e registrar URL real, commit e recursos.
6. Produção somente após aprovação expressa, conforme documento do proprietário.

Rollback: manter a publicação atual e seus dados intactos; recursos de staging separados. Futuras migrações aditivas e backup de D1 antes de atualizar ambientes com dados.
