import Link from "next/link";
import { ArrowRight, AudioLines, Radio, ShieldCheck } from "lucide-react";
import DesktopDevices from "@/components/dashboard/DesktopDevices";
import { PageHeader } from "@/components/dashboard/DashboardUI";
import DesktopDownload from "@/components/DesktopDownload";

export default function DesktopPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Intégrations"
        title="Twichify Desktop"
        description="Gère les ordinateurs reliés à ton compte et choisis comment Desktop alimente tes widgets."
      />

      <section className="rounded-2xl border border-purple-500/30 bg-purple-500/[0.06] p-5 sm:p-6">
        <h2 className="text-base font-semibold text-white">Installer l&apos;application</h2>
        <ol className="mt-2 mb-4 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-zinc-400">
          <li>Télécharge et lance l&apos;installateur.</li>
          <li>Dans l&apos;application, clique sur Se connecter et vérifie que le code affiché ici est le même.</li>
          <li>Lance ta musique : le widget est alimenté, sans clés d&apos;API Spotify.</li>
        </ol>
        <DesktopDownload />
      </section>

      <DesktopDevices />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-300">
              <Radio size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">Priorité des sources</h2>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Classe Desktop et Spotify par ordre de préférence. Le réglage est partagé avec l&apos;application Windows.
              </p>
              <Link
                href="/dashboard/design?tab=sources"
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-violet-500/40 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Régler l&apos;ordre des sources <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
              <AudioLines size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">Sources audio de l&apos;ordinateur</h2>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                Autorise ou masque les applications audio depuis Twichify Desktop. Ce filtre est propre à chaque PC.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                Windows identifie le navigateur comme une seule application : Desktop ne peut pas différencier YouTube des autres sites ouverts dedans.
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">À retenir</h2>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-zinc-400">
              <li>Une source hors ligne ou non configurée laisse la place à la suivante dans la liste.</li>
              <li>Une source prioritaire en pause masque le widget : il ne bascule pas vers une autre musique.</li>
              <li>Un signal Desktop est considéré actif pendant 15 secondes après sa dernière mise à jour.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
