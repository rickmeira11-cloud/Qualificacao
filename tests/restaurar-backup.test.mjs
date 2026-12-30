import test from 'node:test';
import assert from 'node:assert/strict';
import { planejar } from '../scripts/restaurar-backup.mjs';

test('planejar lista as tabelas do backup na ordem de dependência', () => {
  const p = planejar({ dados: { lead_contatos: [{}, {}], leads: [{}], empresas: [{}], outra: [{}] } });
  assert.deepEqual(p, [{ tabela: 'empresas', linhas: 1 }, { tabela: 'leads', linhas: 1 }, { tabela: 'lead_contatos', linhas: 2 }]);
});
test('planejar recusa arquivo sem dados', () => { assert.throws(() => planejar({})); });
