# Paper Saver 論文快存

A Chrome extension that saves the paper you are reading to a searchable list with one shortcut. The interface is in Traditional Chinese.

- Records title, link, publication date, venue and your own note
- Recognizes arXiv, OpenReview, ACL Anthology, CVF Open Access, PMLR and NeurIPS pages, and maps PDF links back to the paper's main page
- Looks up missing venues in the background through Semantic Scholar
- Searches and sorts the list, exports to CSV, and backs up to JSON
- Stores everything locally in the browser

## Install

1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.

Requires Chrome 116 or later.

## Use

| Shortcut | Action |
|---|---|
| `Alt+S` | Save the current paper |
| `Alt+L` | Open the list |

Built with plain JavaScript on Manifest V3, with no dependencies.
