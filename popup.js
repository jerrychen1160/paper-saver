const $ = id => document.getElementById(id);
const send = m => chrome.runtime.sendMessage(m);
let url;

const venueHint = p => p.lookup === 'pending' ? '頁面沒寫，背景查詢中…' : '沒查到，可以自己填';
function show(p) {
  $('title').textContent = p.title;
  $('date').textContent = `發表：${p.published || '未知'}　存入：${p.savedDate}`;
  if (document.activeElement !== $('venue')) $('venue').value = p.venue;
  $('venue').placeholder = venueHint(p);
}

$('open').onclick = async () => { await send({ type: 'openList' }); window.close(); };
$('remove').onclick = async () => { await send({ type: 'remove', url }); window.close(); };
for (const f of ['venue', 'note'])
  $(f).oninput = () => send({ type: 'edit', url, fields: { [f]: $(f).value } });
document.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) window.close(); };
chrome.storage.onChanged.addListener(ch => { const p = ch['p:' + url]?.newValue; if (p) show(p); });

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const r = await send({ type: 'save', tabId: tab.id });
if (!r.ok) {
  $('status').textContent = r.error;
  $('status').classList.add('err');
} else {
  url = r.paper.url;
  $('status').textContent = r.existed ? '這篇之前就存過了' : r.partial ? '✓ 已存（這頁沒有完整論文資料，請確認內容）' : '✓ 已存';
  $('note').value = r.paper.note;
  show(r.paper);
  $('body').hidden = $('remove').hidden = false;
  $('note').focus();
}
