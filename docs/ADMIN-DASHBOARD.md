# Painel administrativo — etapa 1

Implementado na branch `feature/admin-dashboard-foundation-20261027`, sem publicação automática.

- Página `/admin`, arquivos `public/admin.html`, `public/admin.css` e `public/admin.js`.
- API `GET /api/admin?days=14` com indicadores agregados reais do D1.
- A autenticação de usuário e dispositivo continua em `person()`; depois, a consulta verifica a tabela `cd_game_admins` no servidor. Sem função pública de cadastrar administrador e sem permissão baseada em email informado pelo navegador.
- Contagens e gráfico não acessam textos de chat, dados íntimos, conteúdos de jogos ou Stories.
- Casais = pares completos; jogos = sessões criadas, não usuários ativos. Indicadores gerais são totais, enquanto o seletor altera apenas o gráfico de cadastros.
- Menus adicionais e moderação sinalizados como pendentes; sem números ilustrativos.

## Verificações necessárias

1. Aplicar migrações do staging, incluindo `cd_personal_invites` e todas as tabelas usadas pelo dashboard.
2. Confirmar identidade administrativa permitida em `cd_game_admins`, seguindo procedimento seguro de bootstrap, sem conceder acesso público.
3. Rodar `node tests/admin-dashboard.mjs`, `node tests/cloudflare-worker.mjs`, `pnpm exec tsc --noEmit` e demais testes.
4. Verificar acesso não autenticado (401), usuário comum (403), administrador (200), períodos, layout desktop/mobile e ambiente vazio.
5. Avaliar RBAC dedicado, trilha de auditoria e módulo de denúncias nas etapas seguintes.

Não publicar na branch `develop` ou promover à produção sem revisão e autorização.
