// Edge Function: cria um usuário (e-mail + senha inicial) e vincula a uma empresa.
// Quem chama precisa ser administrador da plataforma ou gestor da empresa (checado com o JWT do chamador).
// Deploy: supabase functions deploy admin-usuarios   (JWT obrigatório, padrão)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { empresa_id, email, senha, papel } = await req.json();
    if (!empresa_id || !email || !senha || String(senha).length < 8) return json({ error: 'dados inválidos' }, 400);
    const auth = req.headers.get('Authorization') || '';
    const user = createClient(URL, ANON, { global: { headers: { Authorization: auth } } });
    const pode = await user.rpc('pode_gerir_empresa', { p_empresa: empresa_id });
    if (pode.error || pode.data !== true) return json({ error: 'sem permissão' }, 403);

    const adm = createClient(URL, SERVICE);
    const novo = await adm.auth.admin.createUser({ email: String(email).trim(), password: String(senha), email_confirm: true });
    if (novo.error && !/already|registered/i.test(novo.error.message)) return json({ error: novo.error.message }, 400);
    // vincula com o JWT do chamador (mantém as regras de limite e permissão do banco)
    const v = await user.rpc('vincular_usuario', { p_empresa: empresa_id, p_email: String(email).trim(), p_papel: papel === 'gestor' ? 'gestor' : 'vendedor' });
    if (v.error) return json({ error: v.error.message }, 400);
    return json({ ok: true });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
