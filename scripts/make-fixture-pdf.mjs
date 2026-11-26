// Generates e2e/fixtures/appel-timci-demo.pdf: a fictitious "appel de fonds" laid out like the TIMCI software
// (same positions as real calls), for the demo copro of src/data/seed.ts. No personal data.
// Compared to the seed, the syndic corrected the parking's lift share but over-billed the garage door (+1,60 €).
// Usage: node scripts/make-fixture-pdf.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'e2e/fixtures/appel-timci-demo.pdf');
const H = 841.68;
const W = 595.2;

// Helvetica widths (1/1000 em) for the characters right-aligned in number columns.
const DIGIT_W = { '.': 278, ' ': 278, '-': 333 };
const numWidth = (s, size) => ([...s].reduce((t, ch) => t + (DIGIT_W[ch] ?? 556), 0) * size) / 1000;

/** @type {{ page: number, x: number, y: number, size: number, bold?: boolean, text: string }[]} */
const items = [];
const t = (page, x, y, size, text, bold = false) => items.push({ page, x, y, size, text, bold });
const r = (page, right, y, size, text, bold = false) => t(page, right - numWidth(text, size), y, size, text, bold);

// ---------------------------------------------------------------- page 1: appel de fonds
t(1, 17, 27, 10, 'GESTION DEMO SYNDIC', true);
t(1, 334, 33, 12, 'APPEL DE FONDS', true);
t(1, 17, 36, 7, "1, place de l'Exemple");
t(1, 17, 46, 7, '69000 LYON');
t(1, 334, 81, 8, '00042 DUBOIS Jean', true);
t(1, 17, 95, 5, 'Gestionnaire:', true);
t(1, 63, 95, 5, 'CAMILLE MARTIN');
t(1, 75, 133, 8, 'Immeuble : 01.23456', true);
t(1, 21, 146, 8, 'RESIDENCE LES CHEVREFEUILLES', true);
t(1, 21, 158, 8, '12 RUE DES LILAS');
t(1, 334, 158, 8, 'M. DUBOIS Jean', true);
t(1, 334, 170, 8, 'RESIDENCE LES CHEVREFEUILLES');
t(1, 21, 182, 8, '69003 LYON');
t(1, 334, 182, 8, '12 rue des Lilas');
t(1, 334, 194, 8, '69003 LYON');
t(1, 20, 200, 6, 'Lyon, le 15/11/2026', true);

t(1, 24, 221, 5, 'Avance Trésorerie', true);
t(1, 87, 221, 5, 'Avance Prov.Art.18', true);
t(1, 155, 221, 5, 'Autres avances', true);
t(1, 216, 221, 5, 'Fonds travaux Alur', true);
r(1, 66, 230, 6, '320.00');
r(1, 266, 230, 6, '1240.00');
t(1, 528, 231, 6, 'Page : 1');

t(1, 89, 243, 6, 'Charges par catégorie', true);
t(1, 268, 243, 6, 'A Répartir', true);
t(1, 319, 243, 6, 'Tantièmes', true);
t(1, 363, 243, 6, 'Total tant.', true);
t(1, 409, 243, 6, 'Votre Q/part', true);
t(1, 467, 243, 6, 'Ch. locatives', true);
t(1, 534, 243, 6, 'T.V.A.', true);
t(1, 20, 256, 9, '4ème PROVISION 01/10/2026 AU 31/12/2026', true);

const lots = [
  {
    head: ['Lot 0101', '(APPARTEMENT Bat:A Eta:1 Por:101)'],
    lines: [
      ['CHARGES GENERALES', '17500.00', '114', '10000', '199.50'],
      ['BATIMENT A (CHEVREFEUILLE)', '690.00', '114', '2422', '32.47'],
      ['PISCINE', '1960.00', '3', '218', '26.97'],
      ['ASCENSEUR BAT A', '510.00', '61', '1000', '31.11'],
      ['FONDS TRAVAUX ALUR', '1300.00', '114', '10000', '14.82'],
    ],
    total: ['Total du Lot 0101', '304.87'],
  },
  {
    head: ['Lot 0012', '(PARKING Bat:A Eta:SSL Por:12)'],
    lines: [
      ['CHARGES GENERALES', '17500.00', '11', '10000', '19.25'],
      ['BATIMENT A (CHEVREFEUILLE)', '690.00', '11', '2422', '3.13'],
      ['PORTAIL COMMUN', '725.00', '1', '98', '7.70'],
      ['PORTE DE GARAGE BAT A', '180.00', '1', '15', '13.60'],
      ['ASCENSEUR BAT A', '510.00', '9', '1000', '4.59'],
      ['FONDS TRAVAUX ALUR', '1300.00', '11', '10000', '1.43'],
    ],
    total: ['Total du Lot 0012', '49.70'],
  },
];
let y = 265;
for (const lot of lots) {
  t(1, 21, y, 7, lot.head[0], true);
  t(1, 63, y, 5, lot.head[1], true);
  y += 9;
  for (const [name, amount, num, den, billed] of lot.lines) {
    t(1, 34, y, 7, name);
    r(1, 316, y, 7, amount);
    r(1, 358, y, 7, num);
    r(1, 402, y, 7, den);
    r(1, 458, y, 7, billed);
    y += 9;
  }
  t(1, 181, y, 7, lot.total[0], true);
  r(1, 458, y, 7, lot.total[1]);
  y += 9;
}
y += 8;
t(1, 24, y, 7, 'A reporter sur le compte', true);
t(1, 118, y, 5, '(ADF: 338.32 + Alur: 16.25)', true);
r(1, 458, y, 7, '354.57');
t(1, 88, 819, 7, 'Suite au verso', true);

// ---------------------------------------------------------------- page 2: relevé de compte
t(2, 17, 23, 10, 'GESTION DEMO SYNDIC', true);
t(2, 293, 27, 12, 'RELEVE DE COMPTE', true);
t(2, 17, 35, 8, '23456 RESIDENCE LES CHEVREFEUILLES');
t(2, 17, 46, 8, '00042 DUBOIS Jean');
t(2, 519, 130, 6, 'Page : 2');
t(2, 50, 143, 6, 'D A T E', true);
t(2, 127, 143, 6, 'L I B E L L É', true);
t(2, 191, 143, 6, 'D E S', true);
t(2, 230, 143, 6, 'O P É R A T I O N S', true);
t(2, 396, 143, 6, 'D E B I T', true);
t(2, 483, 143, 6, 'C R E D I T', true);
const entries = [
  ['01/01/2026', 'Fonds Travaux ALUR 5.00%/BUDGET', '16.25', ''],
  ['01/01/2026', '1ère PROV. 010126-310326', '338.32', ''],
  ['06/01/2026', 'Virement de M. JEAN DUBOIS', '', '354.57'],
  ['01/04/2026', 'Fonds Travaux ALUR 5.00%/BUDGET', '16.25', ''],
  ['01/04/2026', '2ème PROV. 010426-300626', '338.32', ''],
  ['03/04/2026', 'Virement de M. JEAN DUBOIS', '', '354.57'],
  ['01/07/2026', 'Fonds Travaux ALUR 5.00%/BUDGET', '16.25', ''],
  ['01/07/2026', '3ème PROV. 010726-300926', '338.32', ''],
  ['04/07/2026', 'Virement de M. JEAN DUBOIS', '', '354.57'],
  ['15/11/2026', 'Fonds Travaux ALUR 5.00%/BUDGET', '16.25', ''],
  ['15/11/2026', '4ème PROV. 011026-311226', '338.32', ''],
];
y = 153;
for (const [date, label, debit, credit] of entries) {
  t(2, 43, y, 7, date);
  t(2, 100, y, 7, label);
  if (debit) r(2, 456, y, 7, debit, true);
  if (credit) r(2, 545, y, 7, credit, true);
  y += 9;
}
r(2, 455, 691, 7, '1418.28', true);
r(2, 545, 691, 7, '1063.71', true);
t(2, 289, 709, 6, 'MONTANT A PAYER', true);
r(2, 456, 709, 7, '354.57', true);
t(2, 46, 762, 6, "DOMICILIATION DE L'IMMEUBLE", true);
t(2, 228, 762, 6, 'REGLEMENT PAR CHEQUE OU PAR VIREMENT', true);
t(2, 260, 790, 6, '-A régler pour le');
t(2, 325, 790, 6, '01/12/26');
t(2, 432, 824, 8, 'Montant dû:', true);
t(2, 506, 824, 8, '354.57', true);

// ---------------------------------------------------------------- minimal PDF writer
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const pageCount = Math.max(...items.map((i) => i.page));
const objects = [];
const add = (body) => (objects.push(body), objects.length);
const catalog = add('');
const pagesObj = add('');
const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
const pageIds = [];
for (let p = 1; p <= pageCount; p++) {
  const stream = items
    .filter((i) => i.page === p)
    .map((i) => `BT /${i.bold ? 'F2' : 'F1'} ${i.size} Tf ${i.x.toFixed(2)} ${(H - i.y).toFixed(2)} Td (${esc(i.text)}) Tj ET`)
    .join('\n');
  const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  pageIds.push(
    add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${font} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${content} 0 R >>`),
  );
}
objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
objects[pagesObj - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
const offsets = [];
objects.forEach((body, i) => {
  offsets.push(Buffer.byteLength(out, 'latin1'));
  out += `${i + 1} 0 obj\n${body}\nendobj\n`;
});
const xref = Buffer.byteLength(out, 'latin1');
out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, Buffer.from(out, 'latin1'));
console.log(`wrote ${OUT} (${pageCount} pages, ${items.length} text items)`);
