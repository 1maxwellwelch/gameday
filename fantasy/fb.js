// Fantasy CBB: Firebase setup + storage encoding shared by the app and the import page.
// Firestore can't hold arrays inside arrays, so each doc is stored as
// { ...simple top-level fields (for queries), _j: "<full JSON>" }.
export const firebaseConfig = {
  apiKey: "AIzaSyB5L2KD2uSVb8UeebCqzX8TEi8ho6GQ9yw",
  authDomain: "fantasy-cbb-c4769.firebaseapp.com",
  projectId: "fantasy-cbb-c4769",
  storageBucket: "fantasy-cbb-c4769.firebasestorage.app",
  messagingSenderId: "497046617073",
  appId: "1:497046617073:web:b0bdf745c111e1f3d9a250"
};
export const OWNER_EMAIL = "1maxwellwelch@gmail.com";

const prim = v => v === null || ["string", "number", "boolean"].includes(typeof v);
export function encode(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (k === "_j") continue;
    if (prim(v) || (Array.isArray(v) && v.length <= 200 && v.every(prim))) out[k] = v;
  }
  out._j = JSON.stringify(data || {});
  return out;
}
export function decode(stored) {
  if (!stored) return stored;
  if (typeof stored._j === "string") { try { return JSON.parse(stored._j); } catch (e) {} }
  const { _j, ...rest } = stored; return rest;
}
