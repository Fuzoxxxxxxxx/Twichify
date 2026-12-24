import { Schema, model, models } from "mongoose";

// Dernier état de lecture envoyé par Twichify Desktop (un document par utilisateur).
// Purgé automatiquement après 24 h sans envoi.
const DesktopNowPlayingSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  title: { type: String, required: true },
  artist: { type: String, default: "" },
  album: { type: String, default: "" },
  cover: { type: String, default: null },
  isPlaying: { type: Boolean, default: false },
  positionMs: { type: Number, default: 0 },
  durationMs: { type: Number, default: 0 },
  updatedAt: { type: Date, required: true, expires: 86400 },
});

const DesktopNowPlaying = models.DesktopNowPlaying || model("DesktopNowPlaying", DesktopNowPlayingSchema);
export default DesktopNowPlaying;
