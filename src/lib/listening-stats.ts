import type { Types } from "mongoose";
import User from "@/models/User";

type CompletedTrack = {
  title: string;
  artist: string;
  albumImageUrl: string | null;
  playedAt: Date;
};

export async function setLastCompletedTrackIfNewer(userId: Types.ObjectId, track: CompletedTrack) {
  await User.updateOne(
    {
      _id: userId,
      $or: [
        { "listeningStats.lastTrack.playedAt": { $exists: false } },
        { "listeningStats.lastTrack.playedAt": null },
        { "listeningStats.lastTrack.playedAt": { $lte: track.playedAt } },
      ],
    },
    { $set: { "listeningStats.lastTrack": track } }
  );
}
