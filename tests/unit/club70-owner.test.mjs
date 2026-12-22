// 70 Club history: commissioner-only editing (Max, Dec 11), on Max's rebuilt Trophy Room (v346).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../fantasy/index.html", import.meta.url), "utf8");

test("the 70 Club section's Edit button shows only for the commissioner", () => {
  const at = src.indexOf('data-edit="club70"'); assert.ok(at > 0, "Edit button found");
  const line = src.slice(src.lastIndexOf("\n", at), at);
  assert.match(line, /\$\{readOnly \|\| S\.isOwner !== true \? null : html`/);
});

test("the history editor's own Edit button shows only for the commissioner", () => {
  const at = src.indexOf('className=${"ac-editb" + (editing ? " on" : "")}'); assert.ok(at > 0);
  assert.match(src.slice(src.lastIndexOf("\n", at), at), /\$\{readOnly \|\| S\.isOwner !== true \? null : html`/);
});
