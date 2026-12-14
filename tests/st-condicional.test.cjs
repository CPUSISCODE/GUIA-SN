// A ST não decorre só da NCM: o Convênio ICMS 142/2018 exige o binômio
// NCM + descrição. Estes testes cobrem a sinalização disso na tela e o
// benefício de insumo agropecuário que acompanha os mesmos NCMs.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const app = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(0)[1];

const COND_PET = 'Só há ST quando o produto for ração tipo "pet" para animais domésticos (CEST 22.001.00). ' +
  'Suplemento, sal mineralizado e ração para rebanho ficam fora da ST.';
const BEN_PET = 'Isento de ICMS nas operações internas no Acre (insumo agropecuário), quando destinado à alimentação animal';
const BASE_PET = 'Convênio ICMS 100/97, cláusula primeira, III (rações, concentrados e suplementos) e VI (sal mineralizado)';

// Três casos: ST condicional com benefício, ST firme e NCM sem ST nenhuma.
const BASE = [
  {ncm:'23099020', descricao:'Preparações à base de sal iodado para alimentação animal',
   segmento:'Rações pet', mva:63.59, monofasico:null,
   st_condicional:true, st_condicao:COND_PET, beneficio:BEN_PET, beneficio_base_legal:BASE_PET},
  {ncm:'23091000', descricao:'Alimentos para cães e gatos',
   segmento:'Rações pet', mva:63.59, monofasico:null,
   st_condicional:false, st_condicao:null, beneficio:null, beneficio_base_legal:null},
  {ncm:'73062900', descricao:'Tubos de revestimento de poços',
   segmento:null, mva:null, monofasico:null,
   st_condicional:false, st_condicao:null, beneficio:null, beneficio_base_legal:null},
];

function boot(t){
  const dom = new JSDOM(html, {runScripts:'outside-only', url:'https://guiasn.test/'});
  t.after(() => dom.window.close());
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.eval(app);
  w.aplicarBaseNcm(BASE);
  return w;
}

const mostrar = (w, ncm) => {
  w.showResult(w.findByNcm(ncm));
  return w.document.getElementById('resultArea');
};

test('os quatro campos de ressalva sobrevivem a aplicarBaseNcm', (t) => {
  const w = boot(t);
  const rec = w.findByNcm('23099020');
  assert.equal(rec.stCondicional, true);
  assert.equal(rec.stCondicao, COND_PET);
  assert.equal(rec.beneficio, BEN_PET);
  assert.ok(rec.beneficioBase.includes('Convênio ICMS 100/97'), rec.beneficioBase);
});

test('findByNcm repassa a ressalva', (t) => {
  const w = boot(t);
  const rec = w.findByNcm('23099020');
  assert.equal(rec.stCondicional, true);
  assert.ok(rec.stCondicao.includes('ração tipo "pet"'));
  assert.equal(w.findByNcm('23091000').stCondicional, false);
});

test('NCM com ST condicional avisa na tela em vez de afirmar ST', (t) => {
  const w = boot(t);
  const area = mostrar(w, '23099020');
  const aviso = area.querySelector('.aviso-condicional');
  assert.ok(aviso, 'o bloco de aviso deveria aparecer');
  assert.ok(aviso.textContent.includes('depende do produto, não só da NCM'));
  assert.ok(aviso.textContent.includes('sal mineralizado'));
  assert.ok(aviso.textContent.includes('binômio NCM + descrição'));
});

test('a etiqueta diz "ST condicionada", não "ST no Acre"', (t) => {
  const w = boot(t);
  const tags = mostrar(w, '23099020').querySelector('.tags').textContent;
  assert.ok(tags.includes('ST condicionada'), tags);
  assert.ok(!tags.includes('ST no Acre —'), tags);
});

test('o benefício e a base legal aparecem', (t) => {
  const w = boot(t);
  const aviso = mostrar(w, '23099020').querySelector('.aviso-condicional').textContent;
  assert.ok(aviso.includes('Benefício possível'));
  assert.ok(aviso.includes('insumo agropecuário'));
  assert.ok(aviso.includes('Decreto AC 921/1998') || aviso.includes('Convênio ICMS 100/97'));
});

test('o aviso lembra da trava do Simples Nacional', (t) => {
  const w = boot(t);
  const aviso = mostrar(w, '23099020').querySelector('.aviso-condicional').textContent;
  assert.ok(aviso.includes('art. 18, § 20'), 'deve citar a LC 123 art. 18 §20');
});

test('NCM com ST firme segue afirmando ST, sem aviso', (t) => {
  const w = boot(t);
  const area = mostrar(w, '23091000');
  assert.equal(area.querySelector('.aviso-condicional'), null);
  const tags = area.querySelector('.tags').textContent;
  assert.ok(tags.includes('ST no Acre'), tags);
  assert.ok(!tags.includes('condicionada'), tags);
});

test('NCM sem ST nenhuma continua sem aviso', (t) => {
  const w = boot(t);
  const area = mostrar(w, '73062900');
  assert.equal(area.querySelector('.aviso-condicional'), null);
  assert.ok(area.querySelector('.tags').textContent.includes('Sem ST no Acre'));
});

test('base antiga, sem as colunas novas, nao quebra a tela', (t) => {
  const w = boot(t);
  // Simula um cache gravado antes desta mudanca.
  w.aplicarBaseNcm([{ncm:'23099020', descricao:'Preparações', segmento:'Rações pet', mva:63.59, monofasico:null}]);
  const area = mostrar(w, '23099020');
  assert.equal(area.querySelector('.aviso-condicional'), null);
  assert.ok(area.querySelector('.tags').textContent.includes('ST no Acre'));
});
