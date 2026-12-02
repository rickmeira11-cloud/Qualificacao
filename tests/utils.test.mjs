// Testa utilidades puras do js/app.js (CNPJ, telefone, mensagens). Rode: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const bloco = src.slice(src.indexOf('// ---- Utilidades puras'), src.indexOf('  var msgRow = null;'));
const { validaCnpj, formataCnpj, normalizaTelefone, montaMensagem, MODELOS_MSG } = new Function(
  `${bloco}\nreturn { validaCnpj, formataCnpj, normalizaTelefone, montaMensagem, MODELOS_MSG };`
)();

test('CNPJ: válido, inválido e repetidos', () => {
  assert.equal(validaCnpj('11.222.333/0001-81'), true);
  assert.equal(validaCnpj('11222333000181'), true);
  assert.equal(validaCnpj('11.222.333/0001-80'), false);
  assert.equal(validaCnpj('00000000000000'), false);
  assert.equal(validaCnpj('123'), false);
  assert.equal(validaCnpj(''), false);
});

test('CNPJ: formatação', () => {
  assert.equal(formataCnpj('11222333000181'), '11.222.333/0001-81');
  assert.equal(formataCnpj('1122'), '1122');
});

test('telefone: normaliza para DDI 55', () => {
  assert.equal(normalizaTelefone('(47) 99999-1234'), '5547999991234');
  assert.equal(normalizaTelefone('47 3333-1234'), '554733331234');
  assert.equal(normalizaTelefone('+55 47 99999-1234'), '5547999991234');
  assert.equal(normalizaTelefone('1234'), '');
  assert.equal(normalizaTelefone(''), '');
});

test('mensagem: usa primeiro nome, empresa e vendedor; cai no modelo geral', () => {
  const m = montaMensagem('Proposta enviada', { contato: 'Maria Souza', empresa: 'Têxtil Alfa' }, 'Ricardo');
  assert.match(m, /^Olá, Maria!/);
  assert.match(m, /Têxtil Alfa/);
  assert.equal(montaMensagem('', { empresa: 'X' }, 'R').startsWith('Olá!'), true);
  assert.equal(montaMensagem('Etapa inexistente', { empresa: 'X' }, 'R').includes('{'), false);
  assert.ok(Object.keys(MODELOS_MSG).length >= 6);
});
