import { readFileSync, writeFileSync } from 'node:fs';
const id = process.argv[2];
if (!id || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) || /^0{8}-/.test(id)) {
  throw new Error('Informe somente o UUID real do D1 novo clima-a-dois-staging. Não informe credenciais.');
}
const path = new URL('../wrangler.staging.json', import.meta.url);
const config = JSON.parse(readFileSync(path, 'utf8'));
config.d1_databases = [{ binding: 'DB', database_name: 'clima-a-dois-staging', database_id: id, migrations_dir: 'drizzle' }];
writeFileSync(path, JSON.stringify(config, null, 2) + '\n');
console.log('D1 de staging configurado. Nenhum acesso remoto foi executado.');
