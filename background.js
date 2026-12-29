import { resolve, parseHtml, toRecord, isBlockedPage, shortVenue, normTitle, localDate } from './lib.js';

const PREFIX = 'p:';
const MAX_TRIES = 10;
const RETRY = 'venue-retry';

// 寫入排隊，避免同時改到同一筆
let queue = Promise.resolve();
const locked = fn => (queue = queue.then(fn, fn));
const getPaper = async url => (await chrome.storage.local.get(PREFIX + url))[PREFIX + url];
const update = (url, change) => locked(async () => {
  const p = await getPaper(url);
  if (!p) return null;
  const next = { ...p, ...(typeof change === 'function' ? change(p) : change) };
  await chrome.storage.local.set({ [PREFIX + url]: next });
  return next;
});

// 在論文頁面裡執行，只讀不改
function readPage() {
  const text = s => document.querySelector(s)?.textContent || '';
  return {
    metas: [...document.querySelectorAll('meta[name],meta[property]')]
      .map(m => [(m.getAttribute('name') || m.getAttribute('property')).toLowerCase(), m.content]),
    title: text('.forum-title h2') || document.title,
    comments: text('td.comments'),
    jref: text('td.jref'),
    info: text('.forum-meta'),
  };
}

async function fetchPage(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return parseHtml(await r.text());
}

async function save(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!/^https?:/.test(tab.url || '')) throw new Error('這個頁面不能存，請在論文網頁上使用。');
  const target = resolve(tab.url);
  const old = await getPaper(target.url);
  if (old) return { paper: old, existed: true };

  let page = null;
  if (target.live) {
    try { page = (await chrome.scripting.executeScript({ target: { tabId }, func: readPage }))[0]?.result; } catch {}
  }
  if ((!page || isBlockedPage(page)) && target.fetchUrl) {
    try { page = await fetchPage(target.fetchUrl); } catch {}
  }
  if (!page && isBlockedPage(tab) || page && isBlockedPage(page))
    throw new Error('這頁還在做瀏覽器驗證，等論文內容出現後再按一次。');
  if (!page) page = { metas: [], title: tab.title || '' };

  const { isPaper, ...rec } = toRecord(page, target);
  const paper = {
    ...rec,
    title: rec.title || tab.title || target.url,
    note: '', savedAt: Date.now(), savedDate: localDate(),
    lookup: !rec.venue && (isPaper || rec.arxivId) ? 'pending' : 'done', tries: 0,
  };
  const existed = await locked(async () => {
    const again = await getPaper(target.url);
    if (!again) await chrome.storage.local.set({ [PREFIX + target.url]: paper });
    return again;
  });
  if (existed) return { paper: existed, existed: true };
  if (paper.lookup === 'pending') {
    await chrome.alarms.create(RETRY, { delayInMinutes: 1, periodInMinutes: 1 });
    lookup(paper);
  }
  return { paper, existed: false, partial: !isPaper };
}

/** 頁面上沒寫會議時，到 Semantic Scholar 查 */
async function lookup(p) {
  const api = 'https://api.semanticscholar.org/graph/v1/paper/';
  const q = p.arxivId ? `arXiv:${p.arxivId}?` : p.doi ? `DOI:${encodeURI(p.doi)}?`
    : `search/match?query=${encodeURIComponent(p.title)}&`;
  let res;
  try { res = await fetch(`${api}${q}fields=title,venue`, { signal: AbortSignal.timeout(15000) }); } catch {}
  if (res?.ok) {
    const j = await res.json().catch(() => ({}));
    const hit = j.data ? j.data[0] : j;
    const same = p.arxivId || p.doi || normTitle(hit?.title) === normTitle(p.title);
    // 只填會議名、不填年份：它給的年份常是 arXiv 年份，不是會議年份
    const venue = same ? shortVenue(hit?.venue) : '';
    return update(p.url, c => ({ lookup: 'done', ...(c.venue || c.venueEdited ? {} : { venue }) }));
  }
  if (res?.status === 404) return update(p.url, { lookup: 'done' });
  return update(p.url, c => ({ tries: c.tries + 1, lookup: c.tries + 1 >= MAX_TRIES ? 'failed' : 'pending' }));
}

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== RETRY) return;
  const all = Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith(PREFIX)).map(e => e[1]);
  const wait = all.filter(p => p.lookup === 'pending').sort((x, y) => x.tries - y.tries);
  if (!wait.length) return chrome.alarms.clear(RETRY);
  await lookup(wait[0]);
});

async function openList() {
  const url = chrome.runtime.getURL('list.html');
  const [ctx] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] });
  if (ctx) {
    await chrome.tabs.update(ctx.tabId, { active: true });
    await chrome.windows.update(ctx.windowId, { focused: true });
  } else await chrome.tabs.create({ url });
}

const handlers = {
  save: m => save(m.tabId),
  edit: m => update(m.url, 'venue' in m.fields ? { ...m.fields, venueEdited: true } : m.fields),
  remove: m => locked(() => chrome.storage.local.remove(PREFIX + m.url)),
  put: m => locked(() => chrome.storage.local.set(Object.fromEntries(m.papers.map(p => [PREFIX + p.url, p])))),
  openList,
};
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (!Object.hasOwn(handlers, m.type)) return;
  handlers[m.type](m).then(r => reply({ ok: true, ...(r || {}) }), e => reply({ ok: false, error: e.message }));
  return true;
});

chrome.commands.onCommand.addListener(c => { if (c === 'open-list') openList(); });
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() =>
    chrome.contextMenus.create({ id: 'list', title: '打開論文清單', contexts: ['action'] }));
});
chrome.contextMenus.onClicked.addListener(openList);
