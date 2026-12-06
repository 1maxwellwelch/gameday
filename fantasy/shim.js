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
      // the image map loads alongside the SDK instead of after it (it used to hold up sign-in by a round trip)
      const blobsP = fetch(IMG + "blobs.json", { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
      const [app, auth, fs, cfg] = await Promise.all([
        import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js"), import("./fb.js?v=2")]);
      const a = app.initializeApp(cfg.firebaseConfig);
      const au = auth.getAuth(a);
      const db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      F = { fs, db, cfg, auth, au };
      try { const c = localStorage.getItem("fcbb-blobs"); if (c) F.blobs = JSON.parse(c); } catch (e) { }
      blobsP.then(b => { if (b) { F.blobs = b; try { localStorage.setItem("fcbb-blobs", JSON.stringify(b)); } catch (e) { } } });
      if (!F.blobs) { try { const bl = await Promise.race([blobsP, new Promise(r => setTimeout(r, 600))]); if (bl) F.blobs = bl; } catch (e) { } }
      // headless sync runner (GitHub Actions) signs in with a short-lived custom token
      try { const ct = sessionStorage.getItem("fcbb-ct"); if (ct) { sessionStorage.removeItem("fcbb-ct"); await auth.signInWithCustomToken(au, ct); } } catch (e) { console.warn("custom token sign-in failed", e && e.code); }
      auth.onAuthStateChanged(au, u => { authUser = u || null; window.FCBB_EMAIL = u ? String(u.email || '').toLowerCase() : ''; gate(); if (u) { authWait.splice(0).forEach(f => f(u)); } });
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
      el.innerHTML = '<div class="fbg-card"><img class="fbg-i" src="icon-192.png?v=5" alt=""><div class="fbg-t">Fantasy CBB</div><button type="button"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Sign in with Google</span></button><div class="fbg-e"></div></div>';
      const st = document.createElement("style");
      st.textContent = '#fb-gate{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:#f4f4f2;font-family:Figtree,"Helvetica Neue",Helvetica,Arial,sans-serif}#fb-gate .fbg-card{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px}#fb-gate .fbg-i{width:64px;height:64px;border-radius:15px;box-shadow:0 6px 18px rgba(0,0,0,.14);margin-bottom:18px}#fb-gate .fbg-t{font:italic 800 46px/1 "Barlow Condensed","Arial Narrow",sans-serif;text-transform:uppercase;color:#111;margin-bottom:28px}#fb-gate button{display:inline-flex;align-items:center;gap:12px;font:600 15px/1 Figtree,"Helvetica Neue",Arial,sans-serif;color:#1f1f1f;background:#fff;border:1px solid #dadce0;border-radius:10px;padding:12px 20px;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.06);transition:box-shadow .15s,border-color .15s}#fb-gate button:hover{border-color:#c4c7cc;box-shadow:0 2px 8px rgba(0,0,0,.1)}#fb-gate .fbg-n{margin-top:14px;font-size:12px;color:#8a8a8a;font-weight:600}#fb-gate .fbg-e{color:#b00;margin-top:10px;font-size:13px;min-height:16px}';
      el.appendChild(st);
      el.querySelector("button").onclick = () => F.auth.signInWithPopup(F.au, new F.auth.GoogleAuthProvider()).catch(e => {
        const c = (e && e.code) || "unknown";
        // phones that block the pop-up (or its storage) get the full-page Google sign-in instead
        if (/popup-blocked|operation-not-supported|web-storage-unsupported|internal-error/.test(c) && F.auth.signInWithRedirect) { F.auth.signInWithRedirect(F.au, new F.auth.GoogleAuthProvider()).catch(() => {}); return; }
        el.querySelector(".fbg-e").textContent = (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" ? "The Google window closed before it finished. Try again." : "Sign-in didn't finish. Try again.") + " (" + c.replace(/^auth\//, "") + ")";
        try { console.warn("sign-in", c, e && e.message); } catch (x) { } });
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
