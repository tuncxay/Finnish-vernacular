import fs from 'node:fs';
const entries = JSON.parse(fs.readFileSync('./data/entries.json', 'utf8'));
const valid = new Set(['arkikieli', 'slg.', 'halv.', 'vulg.']);
entries.forEach((e, i) => {
  if (!e.id || !e.headword || !valid.has(e.register) || !Array.isArray(e.examples)) {
    throw new Error(`Hata satır ${i}: ${JSON.stringify(e)}`);
  }
});
console.log(`DOĞRULAMA BAŞARILI: ${entries.length} madde hazır.`);
