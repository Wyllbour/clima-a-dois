import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const config = JSON.parse(readFileSync(new URL('../wrangler.staging.json', import.meta.url), 'utf8'));
const binding = config.d1_databases?.find(d => d.binding === 'DB');
if (config.name !== 'clima-a-dois-staging' || !binding?.database_id || binding.database_name !== 'clima-a-dois-staging') {
  throw new Error('Configure primeiro o D1 novo de staging com node scripts/configure-staging.mjs UUID_REAL.');
}
const result = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--config', 'wrangler.staging.json'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
