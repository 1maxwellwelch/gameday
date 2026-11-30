// Fantasy CBB headless sync: opens the live app as the commissioner and leaves it running,
// so ESPN sync (box scores, live scores, news, AP poll) happens with no browser open anywhere.
// Runs in GitHub Actions. Needs the FIREBASE_SA secret (Firebase service account JSON).
import admin from "firebase-admin";
import puppeteer from "puppeteer";

const URL = process.env.APP_URL || "https://1maxwellwelch.github.io/gameday/fantasy/?runner=1";
const OWNER = "1maxwellwelch@gmail.com";
const MINUTES = +(process.env.RUN_MINUTES || 55);

const sa = JSON.parse(process.env.FIREBASE_SA || "{}");
if (!sa.project_id) { console.error("FIREBASE_SA secret is missing."); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(sa) });
const uid = (await admin.auth().getUserByEmail(OWNER)).uid;
const token = await admin.auth().createCustomToken(uid);

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) console.log("[page]", m.text().slice(0, 300)); });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 300)));
await page.evaluateOnNewDocument(t => { try { if (!localStorage.getItem("fcbb-ct-used")) { sessionStorage.setItem("fcbb-ct", t); localStorage.setItem("fcbb-ct-used", "1"); } } catch (e) { } }, token);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });

const status = () => page.evaluate(async () => {
  try {
    const db = await window.claude.use("db"); const u = await window.claude.use("user");
    const [live, lock, err] = await Promise.all(["sync/live", "sync/lock", "sync/err"].map(p => db.doc(p).get().then(s => s.data() || {})));
    return { owner: await u.isOwner(), live: live.at ? new Date(live.at).toISOString() : null, lock: lock.id || null, lockAt: lock.at ? new Date(lock.at).toISOString() : null, err: err.at ? { at: new Date(err.at).toISOString(), code: err.code, msg: String(err.msg || "").slice(0, 160) } : null };
  } catch (e) { return { error: String(e) }; }
});

const end = Date.now() + MINUTES * 60e3;
let n = 0;
while (Date.now() < end) {
  await new Promise(r => setTimeout(r, n ? 5 * 60e3 : 45e3));
  n++;
  console.log(new Date().toISOString(), JSON.stringify(await status()));
  // a fresh page every 20 minutes keeps memory low and picks up new app versions
  if (n % 4 === 0 && Date.now() < end - 5 * 60e3) { await page.reload({ waitUntil: "domcontentloaded" }).catch(() => { }); }
}
await browser.close();
process.exit(0);
