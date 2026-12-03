import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { montar } from '../build.mjs';

test('js/app.js está em sincronia com src/ (rode: node build.mjs)', () => {
  assert.equal(fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), montar());
});
