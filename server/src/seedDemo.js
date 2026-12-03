import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { Book, Category } from './models/index.js';
import { storage } from './utils/storage.js';

// Builds a small valid multi-page PDF so the reader can be tried without uploading anything.
function makePdf(title, pages) {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const esc = (s) => s.replace(/[\\()]/g, '\\$&');
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // pages placeholder
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
  const kids = [];
  for (let i = 1; i <= pages; i++) {
    const lines = [`BT /F2 26 Tf 72 700 Td (${esc(title)}) Tj ET`, `BT /F1 14 Tf 72 660 Td (Chapter ${i}) Tj ET`];
    for (let l = 0; l < 22; l++) lines.push(`BT /F1 12 Tf 72 ${620 - l * 22} Td (${esc('This is sample reading text for page ' + i + ', line ' + (l + 1) + '. Time2Cart E-Book Library demo content.')}) Tj ET`);
    lines.push(`BT /F1 10 Tf 290 40 Td (- ${i} -) Tj ET`);
    const stream = lines.join('\n');
    const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${c} 0 R /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${pages} >>`;
  let out = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

const DEMO = [
  ['Bhagavad Gita - Selected Verses', 'Vyasa', 'Bhagavad Gita', 'Sanskrit', 'free', true, 12, 'gita,spiritual,wisdom'],
  ['Ramayanam - A Short Retelling', 'Valmiki', 'Ramayanam', 'English', 'free', true, 10, 'ramayana,epic'],
  ['Mahabharatham Stories for Young Readers', 'Vyasa', 'Mahabharatham', 'English', 'subscription', true, 14, 'mahabharata,stories'],
  ['Thirukkural Essentials', 'Thiruvalluvar', 'Tamil Literature', 'Tamil', 'free', false, 8, 'tamil,kural'],
  ['Devotional Songs Collection', 'Various Authors', 'Samy Padalgal', 'Tamil', 'subscription', false, 9, 'songs,devotional'],
  ['Introduction to Science', 'Time2Cart Editors', 'Science and Technology', 'English', 'subscription', false, 11, 'science,education'],
];

export async function seedDemo() {
  if (await Book.countDocuments()) return;
  for (const [title, author, cat, language, access, featured, pages, tags] of DEMO) {
    const c = await Category.findOne({ name: cat }); if (!c) continue;
    const tmp = path.join(os.tmpdir(), crypto.randomUUID() + '.pdf');
    const buf = makePdf(title, pages); fs.writeFileSync(tmp, buf);
    const key = `books/${crypto.randomUUID()}.pdf`;
    await storage.put(key, tmp, 'application/pdf'); fs.rmSync(tmp, { force: true });
    await Book.create({ title, author, category: c._id, language, access, featured, pages, tags: tags.split(','), format: 'pdf', fileKey: key, fileSize: buf.length, published: true,
      description: `${title} - a sample book included so you can try the secure online reader. Replace it by uploading real books from the admin panel.` });
  }
  console.log('Demo books created');
}
