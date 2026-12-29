const $ = id => document.getElementById(id);
const send = m => chrome.runtime.sendMessage(m);
let papers = [], sort = 'savedAt', desc = true, removed, timer;

async function load() {
  papers = Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('p:')).map(e => e[1]);
  render();
}
function visible() {
  const words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
  return papers.filter(p => {
    const t = [p.title, p.venue, p.published, p.savedDate, p.note, p.url].join(' ').toLowerCase();
    return words.every(w => t.includes(w));
  }).sort((a, b) => {
    const x = a[sort], y = b[sort];
    if (!x !== !y) return x ? -1 : 1; // 空白的排最後
    const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'zh-Hant', { numeric: true });
    return desc ? -c : c;
  });
}
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
function field(p, name, hint) {
  const i = el('input', { value: p[name] || '', placeholder: hint, ariaLabel: `${name === 'venue' ? '會議' : '筆記'}：${p.title}` });
  i.onchange = () => send({ type: 'edit', url: p.url, fields: { [name]: i.value.trim() } });
  i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) i.blur(); };
  return i;
}
function render() {
  const rows = visible();
  $('rows').replaceChildren(...rows.map(p => el('tr', {},
    el('td', {}, el('a', { href: p.url, target: '_blank', rel: 'noreferrer', textContent: p.title }), el('small', { textContent: p.url })),
    el('td', {}, field(p, 'venue', p.lookup === 'pending' ? '查詢中…' : '未知，可填')),
    el('td', { textContent: p.published || '—' }), el('td', { textContent: p.savedDate }),
    el('td', {}, field(p, 'note', '加筆記')),
    el('td', { className: 'c-del' }, el('button', { textContent: '刪除', onclick: () => del(p) })))));
  document.querySelectorAll('th button').forEach(b => {
    b.dataset.label ??= b.textContent;
    b.textContent = b.dataset.label + (b.dataset.s === sort ? (desc ? ' ↓' : ' ↑') : '');
  });
  $('count').textContent = rows.length === papers.length ? `共 ${papers.length} 篇` : `找到 ${rows.length} 篇，共 ${papers.length} 篇`;
  $('table').hidden = !rows.length;
  $('empty').hidden = !!rows.length;
  $('empty').textContent = papers.length ? '沒有符合的論文，換個關鍵字試試。' : '還沒有論文。打開一篇論文，按 Alt+S（Mac 是 Option+S）就會出現在這裡。';
}
async function del(p) {
  await send({ type: 'remove', url: p.url });
  removed = p; $('undo').hidden = false;
  clearTimeout(timer); timer = setTimeout(() => $('undo').hidden = true, 8000);
}
$('undoBtn').onclick = async () => { await send({ type: 'put', papers: [removed] }); $('undo').hidden = true; };
$('q').oninput = render;
document.querySelectorAll('th button').forEach(b => b.onclick = () => {
  if (sort === b.dataset.s) desc = !desc;
  else { sort = b.dataset.s; desc = sort === 'savedAt' || sort === 'published'; }
  render();
});

function download(name, text, type) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const today = () => new Date().toLocaleDateString('sv');
$('csv').onclick = () => {
  // 開頭是 = + - @ 的文字加上 '，避免 Excel 當成公式
  const cell = s => `"${String(s ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = visible().map(p => [p.title, p.venue, p.published, p.savedDate, p.url, p.note].map(cell).join(','));
  download(`papers-${today()}.csv`, '\ufeff' + ['標題,會議,發表日期,存入日期,網址,筆記', ...lines].join('\r\n'), 'text/csv');
};
$('backup').onclick = () => download(`papers-backup-${today()}.json`, JSON.stringify(papers, null, 1), 'application/json');
$('restore').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const data = JSON.parse(await $('file').files[0].text());
    const ok = data.filter(p => p && /^https?:\/\//.test(p.url) && typeof p.title === 'string');
    const have = new Set(papers.map(p => p.url));
    const add = ok.filter(p => !have.has(p.url));
    await send({ type: 'put', papers: add });
    $('count').textContent = `已還原 ${add.length} 篇，${ok.length - add.length} 篇原本就有`;
  } catch { $('count').textContent = '這個檔案讀不出來，請選「備份」產生的 .json 檔。'; }
  $('file').value = '';
};
// 正在打字時先不重畫，離開欄位再更新
let stale = false;
const typing = () => document.activeElement?.closest?.('#rows') && document.activeElement.tagName === 'INPUT';
chrome.storage.onChanged.addListener(() => { if (typing()) stale = true; else load(); });
document.addEventListener('focusout', () => setTimeout(() => { if (stale && !typing()) { stale = false; load(); } }));
load();
