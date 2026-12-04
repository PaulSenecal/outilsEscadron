// Version de l'outil « Suivi du personnel » (suivi/index.html) pour l'intégration continue.
//   node .github/scripts/version-suivi.mjs verifier   VERSION = première entrée de NOUVEAUTES, et VERSION augmentée
//                                                    si suivi/index.html a changé depuis la dernière étiquette suivi-v*
//   node .github/scripts/version-suivi.mjs version    affiche la version (ex. 3.32)
//   node .github/scripts/version-suivi.mjs notes      notes de version (Markdown) tirées de NOUVEAUTES
// Aucune donnée : ne lit que le code public de suivi/index.html.
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const FICHIER = "suivi/index.html";
const html = fs.readFileSync(FICHIER, "utf8");
const version = (/const VERSION = "([^"]+)";/.exec(html) || [])[1];
const bloc = html.split("const NOUVEAUTES = [")[1] || "";
const entree = /\{\s*v:\s*"([^"]+)",\s*date:\s*"([^"]*)",\s*items:\s*\[([\s\S]*?)\]\s*\}/.exec(bloc);
const items = entree ? [...entree[3].matchAll(/"(?:[^"\\]|\\.)*"/g)].map(m => JSON.parse(m[0])) : [];
const comparer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const git = (...a) => { try { return execFileSync("git", a, { encoding: "utf8" }).trim(); } catch { return ""; } };
const echec = msg => { console.error("✗ " + msg); process.exit(1); };

const action = process.argv[2] || "verifier";
if (!version) echec(`VERSION introuvable dans ${FICHIER}`);
if (action === "version") { console.log(version); process.exit(0); }
if (action === "notes") {
  console.log(`Suivi du personnel, version ${version}${entree?.[2] ? ` (${entree[2]})` : ""}\n\n${items.map(t => "- " + t).join("\n")}`);
  process.exit(0);
}
if (!entree) echec("NOUVEAUTES : aucune entrée lisible");
if (entree[1] !== version) echec(`la première entrée de NOUVEAUTES (${entree[1]}) doit être la version ${version}`);
if (!items.length) echec(`NOUVEAUTES ${version} : aucun texte pour les utilisateurs`);
// Dernière version publiée (étiquettes suivi-vX.Y, la plus haute)
const tags = git("tag", "--list", "suivi-v*").split("\n").filter(Boolean).map(t => t.slice("suivi-v".length)).sort(comparer);
const derniere = tags.at(-1);
if (!derniere) { console.log(`✓ Version ${version} (aucune version publiée pour l'instant)`); process.exit(0); }
const c = comparer(version, derniere);
if (c < 0) echec(`VERSION ${version} est plus ancienne que la dernière publiée (${derniere})`);
if (c === 0 && git("diff", "--name-only", `suivi-v${derniere}`, "--", FICHIER))
  echec(`${FICHIER} a changé depuis la version ${derniere} : incrémenter VERSION et ajouter une entrée en tête de NOUVEAUTES`);
console.log(`✓ Version ${version}${c > 0 ? ` (nouvelle, dernière publiée : ${derniere})` : " (déjà publiée, code inchangé)"}`);
