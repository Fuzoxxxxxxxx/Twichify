// Compte les écoutes en double dans l'historique. LECTURE SEULE : rien n'est modifié.
// Lancement : node --env-file=.env.local scripts/verifier-doublons.mjs
import mongoose from "mongoose";

const MIN_MS = 15_000; // en dessous, le site considère l'écoute comme un skip
const MARGIN_MS = 30_000;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL est absent : vérifie le nom du fichier passé à --env-file.");
  process.exit(1);
}

await mongoose.connect(process.env.DATABASE_URL);
const history = mongoose.connection.db.collection("trackhistories");

for (const user of await history.distinct("user")) {
  const docs = await history.find({ user }).sort({ playedAt: 1 }).toArray();
  const lastByTitle = new Map(); // titre → fin de sa dernière écoute
  const duplicates = [];

  for (const doc of docs) {
    const start = doc.playedAt.getTime();
    const previousEnd = lastByTitle.get(doc.title);
    // Doublon probable : le même titre recommence avant la fin (+ 30 s) de l'entrée précédente.
    if (previousEnd !== undefined && start <= previousEnd + MARGIN_MS) duplicates.push(doc);
    lastByTitle.set(doc.title, Math.max(previousEnd ?? 0, start + (doc.msPlayed || 0)));
  }

  const counted = (list) => list.filter((d) => (d.msPlayed || 0) >= MIN_MS).length;
  const firstDesktop = docs.find((d) => d.desktopStartedMs != null);
  const before = firstDesktop ? docs.filter((d) => d.playedAt < firstDesktop.playedAt) : [];

  console.log(`\nUtilisateur ${user}`);
  console.log(`  Écoutes en base                 : ${docs.length} (dont ${counted(docs)} de 15 s ou plus)`);
  console.log(`  Doublons probables              : ${duplicates.length} (dont ${counted(duplicates)} de 15 s ou plus)`);
  console.log(`  Reliées à une écoute Desktop    : ${docs.filter((d) => d.desktopStartedMs != null).length}`);
  if (firstDesktop) {
    console.log(`  Première écoute Desktop         : ${firstDesktop.playedAt.toLocaleString("fr-FR")}`);
    console.log(`  Écoutes antérieures (site seul) : ${before.length} (dont ${counted(before)} de 15 s ou plus)`);
  }
}

await mongoose.disconnect();
