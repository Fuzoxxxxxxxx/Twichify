"use client";

import { useRef, type DragEvent } from "react";
import { ChevronDown, ChevronUp, GripVertical, Laptop, Music2 } from "lucide-react";
import {
  MUSIC_SOURCES,
  normalizeMusicSourcePriority,
  type MusicSourceId,
} from "@/lib/music-source-priority";

const SOURCE_ICONS = {
  desktop: Laptop,
  spotify: Music2,
} as const;

interface MusicSourcePriorityEditorProps {
  value: MusicSourceId[];
  onChange: (value: MusicSourceId[]) => void;
  disabled?: boolean;
}

export default function MusicSourcePriorityEditor({
  value,
  onChange,
  disabled = false,
}: MusicSourcePriorityEditorProps) {
  const dragging = useRef<MusicSourceId | null>(null);
  const order = normalizeMusicSourcePriority(value);

  const move = (source: MusicSourceId, targetIndex: number) => {
    const next = [...order];
    const fromIndex = next.indexOf(source);
    if (fromIndex < 0 || targetIndex < 0 || targetIndex >= next.length || fromIndex === targetIndex) return;
    next.splice(fromIndex, 1);
    next.splice(targetIndex, 0, source);
    onChange(next);
  };

  const onDrop = (event: DragEvent<HTMLLIElement>, target: MusicSourceId) => {
    event.preventDefault();
    const source = dragging.current;
    dragging.current = null;
    if (source) move(source, order.indexOf(target));
  };

  return (
    <div className="space-y-3">
      <ol aria-label="Ordre de priorité des sources" className="space-y-2">
        {order.map((id, index) => {
          const source = MUSIC_SOURCES.find((item) => item.id === id)!;
          const Icon = SOURCE_ICONS[id];

          return (
            <li
              key={id}
              draggable={!disabled}
              onDragStart={(event) => {
                dragging.current = id;
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", id);
                event.currentTarget.classList.add("opacity-50");
              }}
              onDragEnd={(event) => {
                dragging.current = null;
                event.currentTarget.classList.remove("opacity-50");
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDrop(event, id)}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 transition-colors hover:border-white/20"
            >
              <GripVertical
                size={17}
                aria-hidden="true"
                className={`shrink-0 ${disabled ? "text-zinc-700" : "cursor-grab text-zinc-500"}`}
              />
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-xs font-bold text-violet-300">
                {index + 1}
              </span>
              <Icon size={17} aria-hidden="true" className="shrink-0 text-violet-300" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-100">{source.label}</span>
                <span className="block text-xs leading-relaxed text-zinc-400">{source.description}</span>
              </span>
              <div className="flex shrink-0 flex-col">
                <button
                  type="button"
                  aria-label={`Monter ${source.label} dans les priorités`}
                  disabled={disabled || index === 0}
                  onClick={() => move(id, index - 1)}
                  className="rounded p-1 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Descendre ${source.label} dans les priorités`}
                  disabled={disabled || index === order.length - 1}
                  onClick={() => move(id, index + 1)}
                  className="rounded p-1 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronDown size={16} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-xs leading-relaxed text-zinc-500">
        La première source configurée disponible est prioritaire. Une source en pause masque le widget au lieu de basculer automatiquement.
      </p>
    </div>
  );
}
