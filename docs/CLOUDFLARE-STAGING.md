# Cloudflare própria — ambiente de teste

## Arquitetura preservada
O frontend atual já é HTML/JS estático e as seis APIs usam `handleApp`. `cloudflare/worker.ts` expõe os mesmos serviços e arquivos diretamente em Workers com Static Assets, sem exigir o runtime de publicação do Sites. Não altera tabelas, autenticação ou regras existentes. Vinext e configuração Sites permanecem disponíveis para a hospedagem original. Não há conversão de banco/framework de negócio nem importação de dados.

`wrangler.staging.json` não contém credenciais e começa sem binding D1. Só é configuração completa após receber o UUID do banco de teste real. `/healthz` responde 503 enquanto faltar banco/Auth/esquema; 200 apenas verifica presença de configuração e acesso à tabela, não entrega de e-mails ou login de ponta a ponta.

## Passos manuais
1. Na Cloudflare, abra D1 SQL Database e crie `clima-a-dois-staging`, um banco novo. Copie seu Database ID (UUID público de configuração, não token). Não importe dados antigos.
2. Na cópia local da branch develop, configure: `node scripts/configure-staging.mjs UUID_DO_BANCO_NOVO`. Versione a alteração de wrangler.staging.json em develop antes de conectar o build.
3. Instale Node compatível com package.json e pnpm na versão indicada em packageManager. No checkout, use `pnpm install --frozen-lockfile`. Para Workers standalone não é necessário executar os scripts de preparação do Sites.
4. Aplique somente migrações versionadas, em banco novo: `pnpm exec wrangler d1 migrations apply clima-a-dois-staging --remote --config wrangler.staging.json`. Confirme no terminal que o nome/ID são exclusivamente os de staging.
5. Configure Auth Supabase separado de produção. O app requer SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY. Configure-os como variáveis/secrets no Worker; não use service_role. Defina URL do site e callbacks após obter a URL real workers.dev. O app gera convites com location.origin, sem domínio fixo.
6. Valide o empacotamento sem publicação com `pnpm run build:cloudflare`. Publicação manual de staging: `pnpm run deploy:staging`. Este comando bloqueia a configuração se faltar o binding D1. A URL real é retornada pela Cloudflare; não foi criada nesta etapa.
7. No painel de integração GitHub, selecione apenas Wyllbour/clima-a-dois, branch develop, root `/`. Build: `pnpm run build:cloudflare`. Deploy: `pnpm run deploy:staging`. O Worker criado pelo proprietário se chama clima-a-dois e será usado como ambiente de teste, ligado exclusivamente ao D1 clima-a-dois-staging. Não habilite deploy da main/produção. Os recursos, variáveis e migrações precisam existir antes do deploy.

Para usar o painel sem CLI, primeiro crie D1 e envie o UUID ao responsável pelo código para atualização do binding. A aplicação das sete migrações e configuração Auth ainda serão necessárias. Nenhuma migração é aplicada automaticamente durante build ou deploy.

## Validação realizada
Teste de roteamento standalone: página inicial, cadastro com query do convite preservada, assets, APIs desconhecidas, métodos, autenticação exigida e health check com falhas discretas. Compilação TypeScript e dry-run Wrangler validam o bundle. Testes de negócio existentes continuam aplicáveis. Não substituem verificação no Worker real nem teste de Auth/Supabase.

## Pendências antes da homologação completa
Bootstrap seguro das primeiras contas/admin em banco vazio; novas regras sociais do documento; Stories e jogos; armazenamento privado R2; configuração Auth/callbacks reais e testes completos com dois casais. Ver docs/MIGRATION-STATUS.md. Nenhum deploy em produção está autorizado por este guia.

Referências: https://developers.cloudflare.com/workers/static-assets/binding/ e https://developers.cloudflare.com/d1/reference/migrations/

## Recursos configurados
D1 de staging criado: clima-a-dois-staging, UUID f083b39f-58d6-4787-8230-40c95b5ed101. As sete migrações foram aplicadas via API com histórico d1_migrations. A instalação nova não recebe administrador por UUID legado; a concessão inicial depende de bootstrap verificado. Worker existente clima-a-dois ainda precisa da build corrigida para develop e de Auth separado.
