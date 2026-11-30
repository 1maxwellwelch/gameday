// On Gamecast: pass the saved YouTube TV title to the page whenever it changes.
function send(v) { window.postMessage(v && v.title ? { type: 'gd-yttv', title: v.title, at: v.at } : { type: 'gd-yttv-ext' }, location.origin); }
function go() { chrome.storage.local.get('yttv', r => send(r.yttv)); }
chrome.storage.onChanged.addListener(ch => { if (ch.yttv) send(ch.yttv.newValue); });
addEventListener('load', () => setTimeout(go, 1500));
