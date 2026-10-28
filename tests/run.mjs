import { spawnSync } from 'node:child_process';
for (const file of ['storage', 'social-game', 'community', 'cloudflare-worker', 'pwa', 'invitations', 'partner-signup', 'calendar-stickers', 'truth-game', 'status-viewer', 'invitations-sessions-push', 'session-bootstrap', 'push-worker-runtime', 'notification-center', 'feed-partners', 'feed-refresh', 'private-games-engine', 'private-games-transport', 'private-games-runtime', 'universe', 'pet', 'pet-runtime', 'pet-v2', 'pet-v2-runtime']) {
    const result = spawnSync(process.execPath, ['tests/' + file + '.mjs'], { stdio: 'inherit' });
    if (result.status !== 0)
        process.exit(result.status || 1);
}
