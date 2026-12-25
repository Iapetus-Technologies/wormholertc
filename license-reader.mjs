import './license-reader.css';

const reader = document.createElement('dialog');
reader.id = 'license-reader';
reader.setAttribute('aria-labelledby', 'license-title');
reader.innerHTML = `
  <header>
    <button type="button" autofocus aria-label="Close license">×</button>
    <div class="license-tools">
      <select aria-label="Jump to section">
        <option value="">Jump to section</option>
        <option value="top">Overview</option>
      </select>
      <a href="/dist/license.txt" download="LICENSE.md">Download .md</a>
    </div>
  </header>
  <article tabindex="0" aria-label="License text">${LICENSE_HTML}</article>`;

const article = reader.querySelector('article');
const title = article.querySelector('h1');
title.id = 'license-title';
reader.querySelector('header').prepend(title);
const jump = reader.querySelector('select');
const headings = new Map();
for (const heading of article.querySelectorAll('h1,h2')) {
  const key = heading.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  headings.set(key, heading);
  heading.tabIndex = -1;
  jump.add(new Option(heading.textContent, key));
}

function visit(key) {
  const heading = headings.get(key);
  if (heading) {
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
  } else {
    article.scrollTop = 0;
    article.focus();
  }
}

jump.onchange = () => {
  visit(jump.value);
  jump.value = '';
};
for (const link of article.querySelectorAll('a')) {
  if (link.getAttribute('href').startsWith('#')) {
    link.onclick = event => {
      event.preventDefault();
      visit(link.hash.slice(1));
    };
  } else {
    // Following the publisher's external link must not end an active session.
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
}
reader.querySelector('button').onclick = () => reader.close();
for (const link of document.querySelectorAll('a[href="/dist/license.txt"]')) {
  link.onclick = event => {
    event.preventDefault();
    reader.showModal();
    article.scrollTop = 0;
  };
}
document.body.append(reader);
