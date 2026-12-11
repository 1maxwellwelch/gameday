/* Test stand-in for fantasy/shim.js. Served in place of shim.js by the smoke tests, so the app runs
   against an in-memory database seeded with a synthetic league. Nothing here can reach Firebase:
   there is no Firebase SDK, no config and no network call. Every write is recorded in window.__writes.
   Unlike Firestore it doesn't reject malformed paths; it only has to stand in for reads and record writes. */
(function () {
  const seed = window.__FCBB_FIXTURE || { docs: {} };
  const store = new Map(Object.entries(seed.docs).map(([p, v]) => [p, JSON.parse(JSON.stringify(v))]));
  const writes = (window.__writes = []);
  const subs = new Set();
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const parent = p => p.split("/").slice(0, -1).join("/");
  const notify = () => subs.forEach(f => { try { f(); } catch (e) { console.warn("fake db listener", e); } });
  let auto = 0;

  const docSnap = path => ({ id: path.split("/").pop(), exists: store.has(path), data: () => clone(store.get(path)), ref: docRef(path) });
  function querySnap(path, cons) {
    let docs = [...store.keys()].filter(k => parent(k) === path).map(docSnap);
    for (const [kind, f, op, v] of cons) {
      if (kind === "where") docs = docs.filter(d => { const x = (d.data() || {})[f];
        return op === "==" ? x === v : op === ">=" ? x >= v : op === "<=" ? x <= v : op === ">" ? x > v : op === "<" ? x < v : op === "array-contains" ? Array.isArray(x) && x.includes(v) : true; });
      if (kind === "orderBy") docs.sort((a, b) => { const x = (a.data() || {})[f], y = (b.data() || {})[f]; return (x > y ? 1 : x < y ? -1 : 0) * (op === "desc" ? -1 : 1); });
      if (kind === "limit") docs = docs.slice(0, f);
    }
    return { docs, empty: !docs.length, size: docs.length, forEach: fn => docs.forEach(fn) };
  }
  const listen = (fn, next) => { const f = () => next && next(fn()); subs.add(f); setTimeout(f, 0); return () => subs.delete(f); };
  const cb = (n, e) => (typeof n === "function" ? n : n && n.next);
  function write(op, path, data) { writes.push({ op, path }); if (op === "delete") store.delete(path); else store.set(path, clone(data)); notify(); }

  function docRef(path) {
    path = path.replace(/^data\/users\/me(\/|$)/, "data/users/test-uid$1");
    return {
      id: path.split("/").pop(), path,
      get: async () => docSnap(path),
      set: async (d, opt) => write("set", path, opt && opt.merge ? { ...(store.get(path) || {}), ...d } : d),
      update: async d => { if (!store.has(path)) throw Object.assign(new Error("No document to update: " + path), { code: "not-found" }); write("update", path, { ...store.get(path), ...d }); },
      delete: async () => write("delete", path),
      onSnapshot: (n, e) => listen(() => docSnap(path), cb(n, e)),
      collection: sub => collRef(path + "/" + sub),
    };
  }
  function collRef(path, cons) {
    cons = cons || [];
    return {
      id: path.split("/").pop(), path,
      doc: id => docRef(path + "/" + (id || "auto" + ++auto)),
      add: async d => { const p = path + "/auto" + ++auto; write("set", p, d); return docRef(p); },
      get: async () => querySnap(path, cons),
      onSnapshot: (n, e) => listen(() => querySnap(path, cons), cb(n, e)),
      where: (f, op, v) => collRef(path, [...cons, ["where", f, op, v]]),
      orderBy: (f, dir) => collRef(path, [...cons, ["orderBy", f, dir || "asc"]]),
      limit: n => collRef(path, [...cons, ["limit", n]]),
    };
  }
  const user = seed.user || { uid: "test-uid", email: "manager@example.test", name: "Test Manager", owner: false };
  window.FCBB_EMAIL = user.email;
  const apis = {
    db: Object.freeze({ doc: docRef, collection: p => collRef(p) }),
    user: Object.freeze({ id: async () => user.uid, isOwner: async () => !!user.owner, name: async () => user.name, email: async () => user.email, signOut: async () => {} }),
    downloads: Object.freeze({ save: async () => {} }),
    assets: Object.freeze({ upload: async () => { throw new Error("no uploads in tests"); }, list: async () => ({ assets: [] }), delete: async () => {} }),
    // the built-in browser: tests never fetch outside pages. (Production returns empty text when a fetch fails;
    // throwing no_mcp takes the app's "no browser" path instead, which is the safer path for an offline test.)
    mcp: Object.freeze({ callTool: async () => { throw Object.assign(new Error("offline test"), { code: "no_mcp" }); } }),
  };
  window.claude = Object.freeze({ use: name => Promise.resolve(apis[name] || null) });
  window.fcbbSignOut = async () => {};
})();
