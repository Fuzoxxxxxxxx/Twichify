import { Schema, model, models } from "mongoose";

// Miniature d'une pochette envoyée par Twichify Desktop (une par morceau et par utilisateur).
// Supprimée après 180 jours sans nouvelle écoute, comme l'historique.
const TrackCoverSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  trackHash: { type: String, required: true },
  key: { type: String, required: true, unique: true },
  data: { type: String, required: true },
  usedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 },
});

TrackCoverSchema.index({ user: 1, trackHash: 1 }, { unique: true });

const TrackCover = models.TrackCover || model("TrackCover", TrackCoverSchema);
export default TrackCover;
