// Restaura um backup diário (JSON do bucket "backups") para o Supabase.
// Uso (no seu computador, nunca cole a chave no chat):
//   node scripts/restaurar-backup.mjs 2026-12-29.json                 -> só mostra o que seria restaurado
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/restaurar-backup.mjs 2026-12-29.json --aplicar
// Restaura por UPSERT (id): recria o que foi apagado e volta o que foi alterado; não apaga nada que exista hoje.
// Cobre só as tabelas do backup: leads, lead_contatos, lead_etapa_hist, lead_audit, lead_arquivos, metas, config_comercial.
// Arquivos anexos (Storage) não fazem parte do backup.
import { readFileSync } from 'node:fs';

export const ORDEM = ['leads', 'lead_contatos', 'lead_etapa_hist', 'lead_audit', 'lead_arquivos', 'metas', 'config_comercial'];

export function planejar(backup) {
  if (!backup || typeof backup !== 'object' || !backup.dados) throw new Error('Arquivo inválido: falta "dados".');
  return ORDEM.filter((t) => Array.isArray(backup.dados[t])).map((t) => ({ tabela: t, linhas: backup.dados[t].length }));
}

async function main() {
  const [arq, flag] = process.argv.slice(2);
  if (!arq) { console.error('Informe o arquivo de backup.'); process.exit(1); }
  const backup = JSON.parse(readFileSync(arq, 'utf8'));
  const plano = planejar(backup);
  console.log('Backup gerado em', backup.geradoEm);
  plano.forEach((p) => console.log(' ', p.tabela.padEnd(18), p.linhas, 'linha(s)'));
  if (flag !== '--aplicar') { console.log('\nNada foi alterado. Rode de novo com --aplicar para restaurar.'); return; }
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.'); process.exit(1); }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, key);
  for (const p of plano) {
    const linhas = backup.dados[p.tabela];
    for (let i = 0; i < linhas.length; i += 500) {
      const r = await sb.from(p.tabela).upsert(linhas.slice(i, i + 500), { onConflict: 'id' });
      if (r.error) { console.error('Falhou em', p.tabela, '-', r.error.message); process.exit(1); }
    }
    console.log('Restaurado:', p.tabela, linhas.length);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
