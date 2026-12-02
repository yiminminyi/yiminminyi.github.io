'use strict';

const storageKey = 'robotics-library:reading-list';
let saved = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(stored)) saved = new Set(stored.filter(value => typeof value === 'string'));
} catch {}

const form = document.querySelector('[data-filters]');
const records = Array.from(document.querySelectorAll('[data-paper]'), card => ({
  card,
  id: card.dataset.paper,
  text: card.dataset.search.toLocaleLowerCase(),
  topics: JSON.parse(card.dataset.topics)
}));
const saves = Array.from(document.querySelectorAll('[data-save]'));

function filter() {
  if (!form) return;
  const terms = form.elements.query.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const topic = form.elements.topic.value;
  const onlySaved = form.elements.saved.checked;
  let count = 0;
  for (const item of records) {
    const match = terms.every(term => item.text.includes(term)) &&
      (!topic || item.topics.includes(topic)) && (!onlySaved || saved.has(item.id));
    item.card.hidden = !match;
    if (match) count += 1;
  }
  document.querySelector('[data-count]').textContent = count + ' 篇';
  document.querySelector('[data-empty]').hidden = count > 0;
}

for (const button of saves) {
  const id = button.dataset.save;
  const label = button.getAttribute('aria-label').substring('加入想读：'.length);
  function updateButton() {
    const selected = saved.has(id);
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-label', (selected ? '取消想读：' : '加入想读：') + label);
    button.querySelector('span').textContent = selected ? '✓' : '＋';
    button.querySelector('b').textContent = selected ? '已标记' : '想读';
  }
  button.addEventListener('click', () => {
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try { localStorage.setItem(storageKey, JSON.stringify([...saved])); } catch {}
    updateButton();
    filter();
  });
  updateButton();
  button.hidden = false;
}

if (form) {
  form.hidden = false;
  form.addEventListener('input', filter);
  form.addEventListener('submit', event => event.preventDefault());
  filter();
}

const view = document.querySelector('[data-view]');
if (view) {
  const panels = document.querySelectorAll('[data-language]');
  function show(mode) {
    document.documentElement.dataset.readingMode = mode;
    for (const panel of panels) panel.hidden = mode !== 'both' && panel.dataset.language !== mode;
  }
  view.addEventListener('change', event => show(event.target.value));
  view.hidden = false;
  show(view.querySelector(':checked').value);
}
