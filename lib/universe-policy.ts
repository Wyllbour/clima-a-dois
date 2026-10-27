// Server-owned rollout. Missing configuration must keep the migration protections on.
// false is reserved for regression fixtures representing the pre-migration application.
export type UniverseEnv = { universo_phase_a?: string; universo_privada_18_enabled?: string };
export const universePhaseA = (env: UniverseEnv) => env.universo_phase_a !== 'false';
export const privateAreaStatus = {
  enabled: false,
  featureFlag: 'universo_privada_18_enabled',
  verificationState: 'not_verified',
  code: 'PRIVATE_AREA_CLOSED',
  message: 'A Privada 18+ ainda não está disponível. A abertura depende da verificação de idade, privacidade e moderação.',
} as const;
// Deliberately no enable path in Phase A. A flag, date of birth or legacy checkbox
// alone must never open an adult API. Verified profiles belong to Phase D.
export function privateAreaDenied() {
  return new Response(JSON.stringify({ error: privateAreaStatus.message, code: privateAreaStatus.code }), {
    status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
