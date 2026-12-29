// 純函式：網址判斷、頁面資料解析、會議名稱整理

const NAMES = ['NeurIPS','NIPS','ICLR','ICML','CVPR','ICCV','ECCV','WACV','BMVC','ACCV','3DV','AAAI','IJCAI',
  'NAACL','EACL','AACL','ACL','EMNLP','COLING','CoNLL','COLM','TACL','TMLR','JMLR','TPAMI','IJCV','KDD','SIGIR',
  'CIKM','WSDM','RecSys','ICDM','SIGGRAPH Asia','SIGGRAPH','UIST','CSCW','INTERSPEECH','Interspeech','ICASSP',
  'ICRA','IROS','CoRL','UAI','AISTATS','COLT','AutoML','MICCAI','ISBI','MIDL','OSDI','SOSP','NSDI','ASPLOS',
  'ISCA','HPCA','SIGCOMM','INFOCOM','MobiCom','MobiSys','SenSys','EuroSys','USENIX Security','NDSS','VLDB',
  'SIGMOD','ICDE','ICSE','ISSTA','PLDI','POPL','OOPSLA','ICCAD','STOC','FOCS','SODA','MLSys','LREC'];
// 這些縮寫太像一般單字，後面有年份才算
const NEED_YEAR = ['DATE','ALT','RSS','MICRO','CHI','WWW','ASE','CCS','FSE','DAC','SDM'];
// 兩位數年份只認 CVPR'23、CVPR23、CVPR-23，避免把「ACL 12 pages」當成 2012
const YEAR = `(?:[\\s'’\\-,]*(?=(?:19|20)\\d\\d)|\\s?['’]|-?)((?:19|20)\\d\\d|\\d\\d)(?!\\d)`;
const VENUE_RE = new RegExp(
  `(?<![A-Za-z])(?:(${NAMES.join('|')})(?:${YEAR})?|(${NEED_YEAR.join('|')})${YEAR})(?![A-Za-z])`, 'g');

const JOURNALS = new Set(['TACL','TMLR','JMLR','TPAMI','IJCV']);
const FULL_NAMES = [
  [/transactions of the association for computational linguistics/i, 'TACL'],
  [/transactions on machine learning research/i, 'TMLR'],
  [/journal of machine learning research/i, 'JMLR'],
  [/transactions on pattern analysis and machine intelligence/i, 'TPAMI'],
  [/international journal of computer vision/i, 'IJCV'],
  [/neural information processing systems/i, 'NeurIPS'],
  [/conference on learning representations/i, 'ICLR'],
  [/international conference on machine learning/i, 'ICML'],
  [/computer vision and pattern recognition/i, 'CVPR'],
  [/winter conference on applications of computer vision/i, 'WACV'],
  [/european conference on computer vision/i, 'ECCV'],
  [/asian conference on computer vision/i, 'ACCV'],
  [/international conference on computer vision/i, 'ICCV'],
  [/british machine vision/i, 'BMVC'],
  [/international joint conference on artificial intelligence/i, 'IJCAI'],
  [/AAAI conference on artificial intelligence/i, 'AAAI'],
  [/empirical methods in natural language/i, 'EMNLP'],
  [/north american chapter/i, 'NAACL'],
  [/european chapter/i, 'EACL'],
  [/asia-pacific chapter/i, 'AACL'],
  [/annual meeting of the association for computational linguistics/i, 'ACL'],
  [/findings of the association for computational linguistics/i, 'ACL'],
  [/conference on computational linguistics/i, 'COLING'],
  [/conference on language modeling/i, 'COLM'],
  [/knowledge discovery (and|&) data mining/i, 'KDD'],
  [/artificial intelligence and statistics/i, 'AISTATS'],
  [/uncertainty in artificial intelligence/i, 'UAI'],
  [/conference on learning theory/i, 'COLT'],
  [/conference on robot learning/i, 'CoRL'],
  [/international conference on robotics and automation/i, 'ICRA'],
  [/intelligent robots and systems/i, 'IROS'],
  [/acoustics, speech,? and signal processing/i, 'ICASSP'],
  [/research and development in information retrieval/i, 'SIGIR'],
  [/information and knowledge management/i, 'CIKM'],
  [/medical image computing/i, 'MICCAI'],
];

const fullYear = y => !y ? '' : y.length === 2 ? '20' + y : y;
const clean = s => (s || '').replace(/\s+/g, ' ').trim();

/** 從一段文字（arXiv comments、OpenReview 資訊列）找出會議 */
export function findVenue(text) {
  text = clean(text);
  const hits = [...text.matchAll(VENUE_RE)];
  if (!hits.length) return '';
  // 有寫 accepted 的優先，其次是有年份的
  const score = h => {
    const before = text.slice(Math.max(0, h.index - 60), h.index);
    return (/(accept|appear|publish|camera)/i.test(before) ? 2 : 0) + (h[2] || h[4] ? 1 : 0);
  };
  const h = hits.reduce((a, b) => score(b) > score(a) ? b : a);
  let name = h[1] || h[3];
  if (name === 'NIPS') name = 'NeurIPS';
  if (name === 'Interspeech') name = 'INTERSPEECH';
  const year = fullYear(h[2] || h[4]);
  const before = text.slice(Math.max(0, h.index - 45), h.index);
  const after = text.slice(h.index + h[0].length, h.index + h[0].length + 30);
  let out = year ? `${name} ${year}` : name;
  if (/workshop/i.test(before + after)) out += ' Workshop';
  else if (/findings/i.test(before + after)) out += ' Findings';
  const submitted = /submitted to|under review|in submission|\bsubmission\b/i.test(text);
  const accepted = /accept|camera.?ready|to appear|published (at|in|as)|\b(oral|poster|spotlight)\b/i.test(text);
  if (submitted && !accepted) out += '（投稿中）';
  return out;
}

/** 把完整會議／期刊名稱縮成簡稱；不認得就保留原名 */
export function shortVenue(full, year = '') {
  full = clean(full);
  if (!full || /^arxiv/i.test(full) || /^corr$/i.test(full)) return '';
  const alias = FULL_NAMES.find(([re]) => re.test(full));
  if (!alias) return findVenue(full) ? withYear(findVenue(full), year) : full;
  if (/findings/i.test(full) && findVenue(full))
    return withYear(findVenue(full).replace(/ Findings$/, ''), year) + ' Findings';
  let name = alias[1];
  if (JOURNALS.has(name)) return name;
  const y = full.match(/\b(19|20)\d\d\b/)?.[0] || year;
  if (y) name += ' ' + y;
  if (/workshop/i.test(full)) name += ' Workshop';
  if (/findings/i.test(full)) name += ' Findings';
  return name;
}
const withYear = (v, y) => !y || /\d{4}/.test(v) || JOURNALS.has(v) ? v : `${v} ${y}`;

export function normDate(s) {
  s = clean(s);
  let m = s.match(/^(\d{4})(?:[-/.](\d{1,2}))?(?:[-/.](\d{1,2}))?/);
  if (m) return [m[1], m[2], m[3]].filter(Boolean).map((x, i) => i ? x.padStart(2, '0') : x).join('-');
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  const d = new Date(s);
  if (!s || isNaN(d)) return s.match(/\b(19|20)\d\d\b/)?.[0] || '';
  return localDate(d);
}
export const localDate = (d = new Date()) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x, i) => i ? String(x).padStart(2, '0') : x).join('-');

/** 同一篇論文的 abs / pdf / html 版本都對到同一個網址 */
export function resolve(raw) {
  const u = new URL(raw);
  const host = u.hostname.replace(/^www\./, '');
  const id = u.pathname.match(/\/(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?\/?$/)?.[1];
  if (id && (/(^|\.)arxiv\.org$/.test(host) || host === 'alphaxiv.org' || host === 'ar5iv.org' ||
      (host === 'huggingface.co' && u.pathname.startsWith('/papers/')))) {
    const url = `https://arxiv.org/abs/${id}`;
    return { url, fetchUrl: url, arxivId: id, live: host === 'arxiv.org' && u.pathname.startsWith('/abs/') };
  }
  if (host === 'openreview.net' && u.searchParams.get('id') && /^\/(forum|pdf)/.test(u.pathname)) {
    const url = `https://openreview.net/forum?id=${encodeURIComponent(u.searchParams.get('id'))}`;
    return { url, fetchUrl: url, live: u.pathname.startsWith('/forum') };
  }
  const swap = path => ({ url: u.origin + path, fetchUrl: u.origin + path, live: false });
  if (host === 'aclanthology.org' && u.pathname.endsWith('.pdf'))
    return swap(u.pathname.replace(/(v\d+)?\.pdf$/, '/'));
  if (host === 'openaccess.thecvf.com' && u.pathname.endsWith('.pdf'))
    return swap(u.pathname.replace('/papers/', '/html/').replace(/\.pdf$/, '.html'));
  if (host === 'proceedings.mlr.press' && u.pathname.endsWith('.pdf'))
    return swap(u.pathname.replace(/\/([^/]+)\/\1\.pdf$/, '/$1.html'));
  if (/^(proceedings\.neurips\.cc|papers\.nips\.cc)$/.test(host) && u.pathname.endsWith('.pdf'))
    return swap(u.pathname.replace('/file/', '/hash/').replace(/-Paper(.*)\.pdf$/, '-Abstract$1.html'));
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/.test(k)) u.searchParams.delete(k);
  return { url: u.href, live: true };
}

const decode = s => s.replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = s => decode((s || '').replace(/<[^>]+>/g, ''));

/** service worker 沒有 DOMParser，抓回來的 HTML 用正規表示式讀 */
export function parseHtml(html) {
  const metas = [];
  for (const [tag] of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const at = {};
    for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))
      at[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4]);
    const name = at.name || at.property;
    if (name && at.content) metas.push([name.toLowerCase(), at.content]);
  }
  return {
    metas,
    title: strip(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]),
    comments: strip(html.match(/<td class="[^"]*\bcomments\b[^"]*">([\s\S]*?)<\/td>/)?.[1]),
    jref: strip(html.match(/<td class="[^"]*\bjref\b[^"]*">([\s\S]*?)<\/td>/)?.[1]),
    info: html.match(/"venue":\s*(?:\{\s*"value":\s*)?"([^"]+)"/)?.[1] || '',
  };
}

/** 頁面資料 → 一筆記錄 */
export function toRecord(page, target) {
  const get = (...names) => {
    for (const n of names) { const v = page.metas.find(m => m[0] === n)?.[1]; if (clean(v)) return clean(v); }
    return '';
  };
  const title = get('citation_title', 'dc.title', 'og:title') || clean(page.title).replace(/^\[[^\]]+\]\s*/, '');
  const published = normDate(get('citation_date', 'citation_publication_date', 'citation_online_date',
    'citation_conference_date', 'citation_year', 'dc.date', 'article:published_time', 'prism.publicationdate'));
  const year = published.slice(0, 4);
  const conf = get('citation_conference_title', 'citation_conference', 'citation_inbook_title');
  const journal = get('citation_journal_title', 'prism.publicationname');
  const jref = clean(page.jref);
  const venue = shortVenue(conf, year) || shortVenue(journal, year) || findVenue(page.comments) ||
    (jref && (findVenue(jref) || shortVenue(jref))) || findVenue(page.info);
  return { title, url: target.url, published, venue: venue || '', doi: get('citation_doi'),
    arxivId: target.arxivId || '', isPaper: page.metas.some(m => m[0] === 'citation_title') };
}

export const isBlockedPage = p => /verifying your browser|just a moment|access denied/i.test(p.title || '');
export const normTitle = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
