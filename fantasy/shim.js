/* Fantasy CBB on GitHub Pages: stands in for claude.ai's window.claude.use(...) so the app runs unchanged.
   db -> Firestore (encoded docs, see fb.js), user -> Firebase Google sign-in, downloads -> browser download,
   assets -> small inline images, mcp (built-in browser) -> plain fetch of the page. */
(function () {
  const SDK = "https://www.gstatic.com/firebasejs/11.0.2/";
  // league images stay on GitHub Pages (Firebase Hosting's free plan has a small daily transfer limit)
  const IMG = /github\.io$/.test(location.hostname) ? "" : "https://1maxwellwelch.github.io/gameday/fantasy/";
  let ready = null, F = null, U = null, authUser = undefined, authWait = [];

  function boot() {
    if (ready) return ready;
    ready = (async () => {
      const [app, auth, fs, cfg] = await Promise.all([
        import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js"), import("./fb.js?v=2")]);
      const a = app.initializeApp(cfg.firebaseConfig);
      const au = auth.getAuth(a);
      const db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      F = { fs, db, cfg, auth, au };
      try { const r = await fetch(IMG + "blobs.json", { cache: "no-cache" }); if (r.ok) F.blobs = await r.json(); } catch (e) { }
      // headless sync runner (GitHub Actions) signs in with a short-lived custom token
      try { const ct = sessionStorage.getItem("fcbb-ct"); if (ct) { sessionStorage.removeItem("fcbb-ct"); await auth.signInWithCustomToken(au, ct); } } catch (e) { console.warn("custom token sign-in failed", e && e.code); }
      auth.onAuthStateChanged(au, u => { authUser = u || null; gate(); if (u) { authWait.splice(0).forEach(f => f(u)); } });
      return F;
    })();
    return ready;
  }
  const signedIn = () => new Promise(res => { if (authUser) res(authUser); else authWait.push(res); });

  /* ---- sign-in screen ---- */
  function gate() {
    let el = document.getElementById("fb-gate");
    if (authUser) { if (el) el.remove(); return; }
    if (authUser === undefined) return;
    if (!el) {
      el = document.createElement("div"); el.id = "fb-gate";
      el.innerHTML = '<div class="fbg-card"><div class="fbg-t">FANTASY CBB</div><div class="fbg-s">2026–27</div><button type="button">Sign in with Google</button><div class="fbg-e"></div></div>';
      const st = document.createElement("style");
      st.textContent = '#fb-gate{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:#f4f4f2;font-family:system-ui,-apple-system,sans-serif}#fb-gate .fbg-card{text-align:center}#fb-gate .fbg-t{font:900 44px/1 "Archivo",system-ui;letter-spacing:-.02em;font-stretch:75%}#fb-gate .fbg-s{color:#777;margin:6px 0 26px}#fb-gate button{font:600 16px system-ui;padding:12px 22px;border-radius:999px;border:0;background:#111;color:#fff;cursor:pointer}#fb-gate .fbg-e{color:#b00;margin-top:12px;font-size:13px}';
      el.appendChild(st);
      el.querySelector("button").onclick = () => F.auth.signInWithPopup(F.au, new F.auth.GoogleAuthProvider()).catch(e => { el.querySelector(".fbg-e").textContent = e.code === "auth/popup-blocked" ? "Allow pop-ups and try again." : "Sign-in didn't finish. Try again."; });
      (document.body || document.documentElement).appendChild(el);
    }
  }

  /* ---- db ---- */
  const enc = d => F.cfg.encode(d);
  const fixBlobs = s => !F.blobs ? s : s.replace(/\/_blob\/([A-Za-z0-9_\-]+)/g, (m, id) => F.blobs[id] ? IMG + "blob/" + F.blobs[id] : m);
  const dec = raw => { if (!raw) return raw; if (typeof raw._j === "string") { try { return JSON.parse(fixBlobs(raw._j)); } catch (e) { } } const { _j, ...r } = raw; return r; };
  const docSnap = s => ({ id: s.id, exists: s.exists(), data: () => (s.exists() ? dec(s.data()) : undefined), ref: docRef(s.ref.path) });
  const qSnap = q => { const docs = q.docs.map(docSnap); return { docs, empty: docs.length === 0, size: docs.length, forEach: f => docs.forEach(f) }; };
  const cb2 = (next, err) => typeof next === "function" ? [next, err] : [next && next.next, next && next.error];

  const fixPath = p => authUser && /^data\/users\/me(\/|$)/.test(p) ? p.replace(/^data\/users\/me/, 'data/users/' + authUser.uid) : p;   // 'me' = the signed-in person
  function docRef(path) {
    path = fixPath(path);
    const r = () => F.fs.doc(F.db, path);
    return {
      id: path.split("/").pop(), path,
      get: () => F.fs.getDoc(r()).then(docSnap),
      set: (d, opt) => opt && opt.merge ? F.fs.runTransaction(F.db, async t => { const s = await t.get(r()); t.set(r(), enc({ ...(s.exists() ? dec(s.data()) : {}), ...d })); }) : F.fs.setDoc(r(), enc(d)),
      update: d => F.fs.runTransaction(F.db, async t => { const s = await t.get(r()); if (!s.exists()) throw Object.assign(new Error("No document to update: " + path), { code: "not-found" }); t.set(r(), enc({ ...dec(s.data()), ...d })); }),
      delete: () => F.fs.deleteDoc(r()),
      onSnapshot: (n, e) => { const [next, err] = cb2(n, e); return F.fs.onSnapshot(r(), s => next && next(docSnap(s)), x => err && err(x)); },
      collection: sub => collRef(path + "/" + sub)
    };
  }
  function collRef(path, cons) {
    path = fixPath(path);
    cons = cons || [];
    const q = () => cons.length ? F.fs.query(F.fs.collection(F.db, path), ...cons.map(c => F.fs[c[0]](...c.slice(1)))) : F.fs.collection(F.db, path);
    const self = {
      id: path.split("/").pop(), path,
      doc: id => docRef(path + "/" + (id || F.fs.doc(F.fs.collection(F.db, path)).id)),
      add: async d => { const ref = F.fs.doc(F.fs.collection(F.db, path)); await F.fs.setDoc(ref, enc(d)); return docRef(ref.path); },
      get: () => F.fs.getDocs(q()).then(qSnap),
      onSnapshot: (n, e) => { const [next, err] = cb2(n, e); return F.fs.onSnapshot(q(), s => next && next(qSnap(s)), x => err && err(x)); },
      where: (f, op, v) => collRef(path, [...cons, ["where", f, op, v]]),
      orderBy: (f, dir) => collRef(path, [...cons, ["orderBy", f, dir || "asc"]]),
      limit: n => collRef(path, [...cons, ["limit", n]])
    };
    return self;
  }
  const dbApi = Object.freeze({ doc: docRef, collection: p => collRef(p) });

  /* ---- user ---- */
  const userApi = Object.freeze({
    id: async () => (await signedIn()).uid,
    isOwner: async () => ((await signedIn()).email || "").toLowerCase() === F.cfg.OWNER_EMAIL,
    name: async () => (await signedIn()).displayName || "",
    email: async () => (await signedIn()).email || "",
    signOut: () => F.auth.signOut(F.au)
  });

  /* ---- downloads ---- */
  const downloadsApi = Object.freeze({
    save: async ({ filename, data, type }) => {
      const blob = data instanceof Blob ? data : new Blob([data], { type: type || "application/octet-stream" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename || "download";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
  });

  /* ---- assets: no file storage on the free plan; new uploads become small inline images ---- */
  const assetsApi = Object.freeze({
    upload: async blob => {
      const url = await new Promise((res, rej) => {
        const img = new Image(), src = URL.createObjectURL(blob);
        img.onload = () => { const m = 320, s = Math.min(1, m / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(src); res(c.toDataURL(/png|svg|webp|gif/.test(blob.type) ? "image/png" : "image/jpeg", .85)); };
        img.onerror = () => { URL.revokeObjectURL(src); rej(new Error("not an image")); }; img.src = src;
      });
      return { id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, contentType: blob.type, size: url.length };
    },
    list: async () => ({ assets: [], usage: { bytes: 0, maxBytes: 1, files: 0, maxFiles: 1 } }),
    delete: async () => { }
  });

  /* ---- mcp: the built-in browser, done with fetch ---- */
  const tabs = {}; let tabN = 0;
  async function pageText(url) {
    let res; try { res = await fetch(url, { cache: "no-store" }); } catch (e) { return ""; }
    if (!res.ok && res.status !== 202) return "";
    const t = await res.text(), ct = res.headers.get("content-type") || "";
    if (/html/i.test(ct) && !/^\s*[\[{]/.test(t)) {
      const d = new DOMParser().parseFromString(t, "text/html"); d.querySelectorAll("script,style,noscript,template").forEach(n => n.remove());
      const el = d.querySelector("article") || d.querySelector("main") || d.body; return el ? (el.innerText || el.textContent || "") : "";
    }
    return t;
  }
  const txt = s => ({ content: [{ type: "text", text: s }] });
  const mcpApi = Object.freeze({
    callTool: async (server, tool, input) => {
      input = input || {};
      if (tool === "preview_start" || tool === "navigate") {
        const id = (tool === "navigate" && input.tabId) || ("t" + (++tabN));
        tabs[id] = { url: input.url, p: pageText(input.url) }; return txt("tabId: " + id);
      }
      if (tool === "get_page_text") {
        const id = input.tabId || Object.keys(tabs).pop(), t = tabs[id];
        if (!t) throw Object.assign(new Error("no tab"), { code: "tab" });
        let body = await t.p; if (input.max_chars) body = body.slice(0, input.max_chars);
        return txt("Title: \nURL: " + t.url + "\nSource element: <body>\n---\n" + body);
      }
      throw Object.assign(new Error("unsupported tool " + tool), { code: "not_in_manifest" });
    }
  });

  const apis = { db: dbApi, user: userApi, downloads: downloadsApi, assets: assetsApi, mcp: mcpApi };
  window.claude = Object.freeze({
    use: name => !apis[name] ? Promise.resolve(null) : boot().then(() => (name === "downloads" || name === "mcp") ? apis[name] : signedIn().then(() => apis[name]))
  });
  boot();
  window.fcbbSignOut = () => boot().then(() => F.auth.signOut(F.au));
})();
