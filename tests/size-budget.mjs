// Fails when fantasy/index.html grows more than 5% in one pull request, unless the PR body has a line
// starting "Size note:" explaining why. Usage: node size-budget.mjs <base file> <head file>
import fs from "node:fs";
const [base, head] = process.argv.slice(2).map(f => fs.statSync(f).size);
const growth = (head - base) / base;
const note = /^\s*size note:/im.test(process.env.PR_BODY || "");
console.log(`index.html: ${base} -> ${head} bytes (${(growth * 100).toFixed(2)}%)`);
if (growth > 0.05 && !note) { console.error("index.html grew more than 5%. Add a 'Size note:' line to the PR description saying why."); process.exit(1); }
