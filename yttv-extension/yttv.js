// On tv.youtube.com: every few seconds, read what's playing (page title + the player's headings) and save it.
let last = '';
function nowPlaying() {
  if (!/\/watch\//.test(location.pathname)) return '';               // only while something is actually playing
  const bits = [document.title.replace(/\s*[-|]\s*YouTube TV\s*$/i, '')];
  document.querySelectorAll('h1, h2, [class*="title" i]').forEach(el => { const t = (el.innerText || '').trim(); if (t && t.length < 120 && !bits.includes(t)) bits.push(t); });
  return bits.filter(Boolean).slice(0, 6).join(' | ');
}
setInterval(() => {
  const t = nowPlaying();
  if (t === last) return; last = t;
  chrome.storage.local.set({ yttv: { title: t, at: Date.now() } });
}, 4000);
