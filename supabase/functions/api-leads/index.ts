// Edge Function: API pública do Mira (/v1/leads, /v1/webhooks). Contrato em docs/api/openapi.yaml.
//
// Deploy:
//   supabase functions deploy api-leads --no-verify-jwt     (a autenticação é por client_id + client_secret, não por JWT)
//   supabase secrets set CRON_SECRET=...                     (só para o envio de webhooks, ver migration_api_webhooks_cron.sql)
// URL: https://<PROJECT_REF>.supabase.co/functions/v1/api-leads/v1/leads

import { makeHandler } from './handler.ts';
import { makeRepo } from './repo.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error('Configuração do Supabase ausente no Edge Function.');

Deno.serve(makeHandler({ repo: makeRepo(SUPABASE_URL, SERVICE_ROLE_KEY), cronSecret: Deno.env.get('CRON_SECRET') }));
