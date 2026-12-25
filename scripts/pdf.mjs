// Copyright (c) 2026 Iapetus Technologies LLC
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { marked } from 'marked';
import { PDFDocument } from 'pdf-lib';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'font-size': { type: 'string' }, reduce: { type: 'string' }, help: { type: 'boolean' } },
});
const usage = `npm run pdf [-- --reduce POINTS]
npm run pdf -- FILE.md [--font-size POINTS]`;
if (values.help) {
  console.log(usage);
  process.exit(0);
}
const [input] = positionals;
const size = Number(values['font-size'] ?? 10.5);
const reduction = values.reduce === undefined ? null : Number(values.reduce);
if (positionals.length > 1 || (input && (!/\.md$/i.test(input) || reduction !== null)) ||
    (!input && values['font-size'] !== undefined) || !(size > 0 && size < Infinity) ||
    (reduction !== null && !(reduction >= 0 && reduction < 8))) {
  throw Error(usage);
}

const company = 'Iapetus Technologies LLC';
const { version } = JSON.parse(readFileSync('package.json'));
const editions = [
  { file: 'Wormhole-RTC-' + version, selector: 'section',
    subject: 'Wormhole RTC features, installation, cloud networking and post-quantum migration.' },
  { file: 'Cloud-deployment', selector: '.cloud', title: 'Cloud deployment and connectivity',
    subject: 'Hosting Wormhole RTC, WebRTC network connectivity, NAT, firewall policies and proposed TURN relay support.' },
  { file: 'PQC-case-study', selector: '.case', title: 'From P-256 to ML-KEM-768',
    subject: 'Migrating Wormhole RTC from P-256 to ML-KEM-768. Engineering case study and practical exercise.' },
];

function font(name, path, weight) {
  const data = readFileSync('node_modules/@fontsource' + path).toString('base64');
  return `@font-face{font-family:${name};font-weight:${weight};src:url(data:font/woff2;base64,${data})}`;
}
const fonts = font('PrintSans', '-variable/manrope/files/manrope-latin-wght-normal.woff2', '200 800') +
  font('PrintMono', '/roboto-mono/files/roboto-mono-latin-400-normal.woff2', '400');

async function render(browser, edition) {
  const page = await browser.newPage();
  await page.emulateMedia({ media: 'print' });
  let output, pages;
  if (input) {
    // A local document URL lets Chromium resolve images relative to the source.
    output = 'build/pdf/' + basename(input).replace(/\.md$/i, '.pdf');
    const html = marked.parse(readFileSync(input, 'utf8'));
    const url = pathToFileURL(resolve(input) + '.html').href;
    await page.route(url, route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'none'"><body>` + html,
    }));
    await page.goto(url);
    await page.addStyleTag({ content: fonts + readFileSync('scripts/markdown-print.css', 'utf8') });
    await page.evaluate(pt => {
      document.title = document.querySelector('h1')?.textContent || 'Markdown';
      document.documentElement.style.fontSize = pt + 'pt';
    }, size);
  } else {
    output = 'docs/' + edition.file + '.pdf';
    await page.goto(pathToFileURL(resolve('docs/Whitepaper.html')).href);
    await page.addStyleTag({ content: fonts + 'body{font-family:PrintSans}pre,code{font-family:PrintMono}' });
    pages = await page.evaluate(({ selector, title, reduction }) => {
      if (title) document.title = 'Wormhole RTC | ' + title;
      if (reduction !== null) document.documentElement.style.setProperty('--type-reduction', reduction + 'pt');
      document.querySelectorAll('section').forEach(s => { if (!s.matches(selector)) s.remove(); });
      const sections = document.querySelectorAll('section');
      sections.forEach((s, i) => {
        if (s.id !== 'cover') s.querySelector('footer span').textContent =
          [i + 1, sections.length].map(n => String(n).padStart(2, '0')).join(' / ');
      });
      return sections.length;
    }, { ...edition, reduction });
  }

  await page.evaluate(async () => {
    // Chromium expands local links into absolute paths containing the build user's home directory.
    for (const link of document.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href');
      if (href.startsWith('#') || link.protocol !== 'file:') continue;
      const label = link.textContent;
      link.replaceWith(href.startsWith('/') || href.startsWith('file:') || href === label
        ? label : label + ' (' + href + ')');
    }
    await Promise.all([...document.images].map(img => img.decode()));
    await document.fonts.ready;
    if (!document.fonts.check('16px PrintSans')) throw Error('Missing print font');
    for (const footer of document.querySelectorAll('body > section > footer')) {
      const section = footer.parentElement;
      if (section.scrollWidth > section.clientWidth ||
          footer.previousElementSibling.getBoundingClientRect().bottom > footer.getBoundingClientRect().top) {
        throw Error('Content exceeds page bounds on ' + section.id);
      }
    }
  });
  const pdf = await PDFDocument.load(await page.pdf({
    printBackground: true, preferCSSPageSize: true, tagged: true, outline: true,
  }));
  if (!input && pdf.getPageCount() !== pages) throw Error('Unexpected pagination in ' + output);
  pdf.setTitle(await page.title());
  pdf.setAuthor(company);
  if (edition) pdf.setSubject(edition.subject);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, await pdf.save());
  console.log(output, '(' + pdf.getPageCount() + ' pages)');
  await page.close();
}

const browser = await chromium.launch();
try {
  if (input) await render(browser);
  else for (const edition of editions) await render(browser, edition);
} finally {
  await browser.close();
}
