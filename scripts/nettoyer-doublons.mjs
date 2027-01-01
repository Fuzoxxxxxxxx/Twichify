// Supprime les écoutes en double de l'historique.
// Aperçu (rien n'est modifié) : node --env-file=.env.local scripts/nettoyer-doublons.mjs
// Suppression                 : node --env-file=.env.local scripts/nettoyer-doublons.mjs --supprimer
//
// Doublon : même titre et même artiste, sur des périodes qui se chevauchent (on n'écoute pas deux fois un
// morceau en même temps). Les écoutes mesurées par Twichify Desktop ne sont jamais supprimées.
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";

const TOLERANCE_MS = 10_000;
const apply = process.argv.includes("--supprimer");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL est absent : vérifie le nom du fichier passé à --env-file.");
  process.exit(1);
}

const fromDesktop = (d) => d.desktopStartedMs != null;
const start = (d) => d.playedAt.getTime();
const end = (d) => start(d) + (d.msPlayed || 0);

const sameArtist = (a, b) => a.artist.startsWith(b.artist) || b.artist.startsWith(a.artist);

const overlaps = (a, b) =>
  Math.abs(start(a) - start(b)) < TOLERANCE_MS ||
  Math.min(end(a), end(b)) - Math.max(start(a), start(b)) > TOLERANCE_MS;

await mongoose.connect(process.env.DATABASE_URL);
const history = mongoose.connection.db.collection("trackhistories");
const toDelete = [];

for (const user of await history.distinct("user")) {
  const groups = new Map();
  for (const doc of await history.find({ user }).toArray()) {
    if (!groups.has(doc.title)) groups.set(doc.title, []);
    groups.get(doc.title).push(doc);
  }

  for (const docs of groups.values()) {
    // Les écoutes Desktop d'abord (références), puis les plus longues.
    docs.sort((a, b) => fromDesktop(b) - fromDesktop(a) || (b.msPlayed || 0) - (a.msPlayed || 0));
    const kept = [];
    for (const doc of docs) {
      const original = !fromDesktop(doc) && kept.find((k) => sameArtist(k, doc) && overlaps(k, doc));
      if (original) toDelete.push({ doc, original });
      else kept.push(doc);
    }
  }
}

const counted = toDelete.filter((d) => (d.doc.msPlayed || 0) >= 15_000);
const minutes = Math.round(counted.reduce((sum, d) => sum + d.doc.msPlayed, 0) / 60_000);
console.log(`Doublons trouvés : ${toDelete.length} (dont ${counted.length} de 15 s ou plus, soit ${minutes} min)`);

const describe = (d) => `${d.playedAt.toLocaleString("fr-FR")}, ${Math.round((d.msPlayed || 0) / 1000)} s`;
for (const { doc, original } of toDelete.slice(0, 10)) {
  console.log(`  ${doc.title} : supprimer [${describe(doc)}], garder [${describe(original)}]`);
}

if (!apply) {
  console.log("\nAperçu seulement. Ajoute --supprimer pour effacer ces écoutes.");
} else if (toDelete.length) {
  // Sauvegarde hors du projet, pour ne pas la publier avec le code.
  const backup = join(homedir(), `twichify-doublons-${Date.now()}.json`);
  writeFileSync(backup, mongoose.mongo.BSON.EJSON.stringify(toDelete.map((d) => d.doc), null, 2));
  const result = await history.deleteMany({ _id: { $in: toDelete.map((d) => d.doc._id) } });
  console.log(`\n${result.deletedCount} écoutes supprimées. Sauvegarde : ${backup}`);
}

await mongoose.disconnect();
