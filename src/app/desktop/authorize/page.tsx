"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import Link from "next/link";
import Logo from "@/components/Logo";
import { ArrowRight, Check, CheckCircle2, Clock3, Laptop, LockKeyhole, RefreshCw, ShieldCheck, XCircle } from "lucide-react";

type RequestInfo = {
  deviceName: string;
  appVersion: string;
  userCode: string;
  status: "pending" | "approved" | "denied";
  expiresAt: string;
};
type Phase = "loading" | "needs-login" | "ready" | "approved" | "denied" | "expired" | "error";

function formatRemaining(ms: number | null) {
  if (ms === null) return "Calcul du délai…";
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function AuthorizeContent() {
  const params = useSearchParams();
  const requestId = params.get("request") ?? "";
  const { data: session, status } = useSession();

  const [phase, setPhase] = useState<Phase>("loading");
  const [info, setInfo] = useState<RequestInfo | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!/^[a-f0-9]{32}$/.test(requestId)) {
      setMessage("Ce lien d'autorisation n'est pas valide. Relance la connexion depuis l'application Twichify Desktop.");
      setPhase("error");
      return;
    }
    if (status === "loading") return;
    if (status === "unauthenticated") {
      setPhase("needs-login");
      return;
    }

    let cancelled = false;
    setPhase("loading");
    fetch(`/api/desktop/auth/request?id=${requestId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setMessage(data.error || "Demande introuvable ou expirée. Relance la connexion depuis l'application.");
          setPhase(res.status === 404 ? "expired" : "error");
          return;
        }
        const expiresAt = new Date(data.expiresAt).getTime();
        if (!Number.isFinite(expiresAt)) {
          setMessage("La demande ne contient pas de date d'expiration valide. Relance la connexion depuis Desktop.");
          setPhase("error");
          return;
        }
        setInfo(data);
        const remaining = Math.max(0, expiresAt - Date.now());
        setRemainingMs(remaining);
        setPhase(
          data.status === "approved"
            ? "approved"
            : data.status === "denied"
              ? "denied"
              : remaining === 0
                ? "expired"
                : "ready"
        );
      })
      .catch(() => {
        if (cancelled) return;
        setMessage("Impossible de contacter Twichify. Réessaie dans un instant.");
        setPhase("error");
      });

    return () => {
      cancelled = true;
    };
  }, [requestId, retryCount, status]);

  useEffect(() => {
    if (phase !== "ready" || !info?.expiresAt) return;

    const expiresAt = new Date(info.expiresAt).getTime();
    if (!Number.isFinite(expiresAt)) return;

    const updateRemaining = () => {
      const remaining = Math.max(0, expiresAt - Date.now());
      setRemainingMs(remaining);
      if (remaining === 0) setPhase("expired");
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [info?.expiresAt, phase]);

  const decide = async (decision: "approve" | "deny") => {
    if (remainingMs === 0) {
      setPhase("expired");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/desktop/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || "L'opération a échoué. Réessaie.");
        setPhase("error");
        return;
      }
      setPhase(decision === "approve" ? "approved" : "denied");
    } catch {
      setMessage("Impossible de contacter Twichify. Réessaie dans un instant.");
      setPhase("error");
    } finally {
      setBusy(false);
    }
  };

  const canRetry = status === "authenticated" && /^[a-f0-9]{32}$/.test(requestId);
  const activeStep = phase === "needs-login" ? 1 : phase === "ready" ? 2 : phase === "approved" ? 3 : null;
  const steps = [
    ["1", "Connecte-toi", "Utilise ton compte Twitch sur le site Twichify."],
    ["2", "Vérifie le code", "Il doit correspondre à celui affiché dans Desktop."],
    ["3", "Autorise le PC", "L’accès reste révocable depuis ton dashboard."],
  ];

  return (
    <main className="relative min-h-screen overflow-hidden bg-zinc-950">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_0%,rgba(147,51,234,0.2),transparent_42%),radial-gradient(ellipse_at_90%_100%,rgba(79,70,229,0.12),transparent_40%)]" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-1 items-center gap-10 px-6 py-10 sm:px-10 xl:grid-cols-[minmax(0,1.05fr)_minmax(380px,.95fr)] xl:gap-20 xl:px-20 xl:py-14">
        <section className="w-full max-w-2xl xl:py-12">
          <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-zinc-300 transition-colors hover:text-white">
            <Logo size={32} />
            Twichify
          </Link>

          <div className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-purple-300">
            <Laptop size={14} /> TWICHIFY DESKTOP <span className="text-zinc-600">/</span> AUTORISATION SÉCURISÉE
          </div>

          {phase === "loading" && (
            <div className="space-y-4" aria-busy="true" aria-live="polite">
              <div className="twichify-skeleton h-8 w-3/4 rounded-lg" />
              <div className="twichify-skeleton h-24 rounded-xl" />
              <div className="twichify-skeleton h-12 rounded-xl" />
            </div>
          )}

          {phase === "needs-login" && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Relie ton ordinateur</h1>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  Connecte-toi avec Twitch pour autoriser Twichify Desktop sur ton compte.
                </p>
              </div>
              <div className="flex gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
                <LockKeyhole size={17} className="mt-0.5 shrink-0 text-emerald-300" />
                <p className="text-sm leading-relaxed text-zinc-300">
                  Tu te connectes directement sur Twitch. Ton mot de passe ne transite jamais par Twichify ni par l&apos;application Desktop.
                </p>
              </div>
              <button
                type="button"
                onClick={() => signIn("twitch", { callbackUrl: window.location.href })}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-purple-600 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
              >
                Se connecter avec Twitch <ArrowRight size={16} />
              </button>
            </div>
          )}

          {phase === "ready" && info && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Autoriser cet ordinateur</h1>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  {session?.user?.name ? <>Tu es connecté en tant que <strong className="text-zinc-200">{session.user.name}</strong>. </> : null}
                  Vérifie les détails et le code avant d&apos;autoriser.
                </p>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: window.location.href })}
                  className="mt-2 cursor-pointer text-xs font-medium text-purple-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
                >
                  Ce n&apos;est pas ton compte ? En changer
                </button>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-500/20 bg-purple-500/10 text-purple-300">
                      <Laptop size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500">Ordinateur</p>
                      <p className="truncate text-sm font-semibold text-white">{info.deviceName}</p>
                    </div>
                  </div>
                  {info.appVersion && <span className="shrink-0 rounded-full border border-white/10 px-2 py-1 text-[11px] text-zinc-400">v{info.appVersion}</span>}
                </div>
                <div className="mt-4 border-t border-white/[0.07] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-zinc-400">Code de vérification</p>
                    <p className={`inline-flex items-center gap-1.5 text-xs tabular-nums ${remainingMs !== null && remainingMs <= 30_000 ? "text-rose-300" : "text-amber-300"}`} role="timer" aria-live="off">
                      <Clock3 size={13} /> Expire dans {formatRemaining(remainingMs)}
                    </p>
                  </div>
                  <p className="mt-3 rounded-xl border border-purple-400/25 bg-gradient-to-br from-purple-500/[0.14] to-purple-500/[0.04] py-4 text-center font-mono text-4xl font-black tracking-[0.3em] text-purple-100 sm:text-5xl" aria-label={`Code de vérification ${info.userCode}`}>
                    {info.userCode}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-300" />
                <p className="text-xs leading-relaxed text-zinc-300">
                  N&apos;autorise que si le code correspond à celui de Desktop et si tu as lancé cette connexion. L&apos;application pourra transmettre la musique détectée et synchroniser tes réglages. Tu peux retirer son accès depuis le dashboard.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => decide("deny")}
                  disabled={busy || remainingMs === 0}
                  className="flex-1 cursor-pointer rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Refuser
                </button>
                <button
                  type="button"
                  onClick={() => decide("approve")}
                  disabled={busy || remainingMs === 0}
                  className="flex-1 cursor-pointer rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Autorisation en cours…" : "Autoriser cet ordinateur"}
                </button>
              </div>
            </div>
          )}

          {phase === "approved" && (
            <div className="space-y-4" aria-live="polite">
              <CheckCircle2 size={42} className="text-emerald-400" />
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Ordinateur autorisé</h1>
              <p className="text-sm leading-relaxed text-zinc-400">
                La connexion se termine automatiquement dans Desktop. Tu peux fermer cette page ou gérer tes appareils.
              </p>
              <Link href="/dashboard/desktop" className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
                Voir mes appareils <ArrowRight size={15} />
              </Link>
            </div>
          )}

          {phase === "denied" && (
            <div className="space-y-4" aria-live="polite">
              <XCircle size={42} className="text-zinc-500" />
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Demande refusée</h1>
              <p className="text-sm leading-relaxed text-zinc-400">Aucun accès n&apos;a été accordé. Tu peux fermer cette page.</p>
            </div>
          )}

          {phase === "expired" && (
            <div className="space-y-4" aria-live="polite">
              <Clock3 size={42} className="text-amber-300" />
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Demande expirée</h1>
              <p className="text-sm leading-relaxed text-zinc-400">
                {message || "Cette demande n'est plus valide."} Relance la connexion depuis Twichify Desktop pour obtenir un nouveau code.
              </p>
            </div>
          )}

          {phase === "error" && (
            <div className="space-y-4" aria-live="polite">
              <XCircle size={42} className="text-rose-400" />
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">Connexion impossible</h1>
              <p className="text-sm leading-relaxed text-zinc-400">{message}</p>
              {canRetry && (
                <button
                  type="button"
                  onClick={() => setRetryCount((count) => count + 1)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-purple-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
                >
                  <RefreshCw size={15} /> Réessayer
                </button>
              )}
              {status === "authenticated" && (
                <Link href="/dashboard/desktop" className="block text-sm text-purple-300 hover:text-purple-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400">
                  Gérer les ordinateurs autorisés
                </Link>
              )}
            </div>
          )}
        </section>

        <aside className="w-full max-w-2xl border-t border-white/[0.07] pt-8 xl:max-w-md xl:justify-self-end xl:border-l xl:border-t-0 xl:py-8 xl:pl-10">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-purple-500/20 bg-purple-500/10 text-purple-300">
            <ShieldCheck size={20} />
          </div>
          <h2 className="mt-5 font-display text-xl font-bold text-white">Une autorisation en trois étapes</h2>
          <ol className="mt-5 space-y-4">
            {steps.map(([number, title, description]) => {
              const isComplete = phase === "approved" || (activeStep !== null && Number(number) < activeStep);
              const isCurrent = Number(number) === activeStep;

              return (
              <li key={number} aria-current={isCurrent ? "step" : undefined} className={`flex gap-3 rounded-xl transition-colors ${isCurrent ? "bg-purple-500/[0.07] p-3" : "p-3"}`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${isComplete ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : isCurrent ? "border-purple-400/30 bg-purple-500/15 text-purple-100" : "border-white/10 bg-white/[0.03] text-zinc-500"}`}>
                  {isComplete ? <Check size={14} /> : number}
                </span>
                <span>
                  <strong className={`block text-sm ${isCurrent ? "text-white" : "text-zinc-200"}`}>{title}</strong>
                  <span className="mt-1 block text-xs leading-relaxed text-zinc-500">{description}</span>
                </span>
              </li>
              );
            })}
          </ol>
          <div className="mt-7 rounded-xl border border-white/[0.07] bg-black/20 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
              <LockKeyhole size={14} className="text-emerald-300" /> Ne partage jamais ton code
            </p>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Si tu n&apos;as pas lancé cette demande ou si les codes diffèrent, refuse-la. L&apos;autorisation peut être retirée à tout moment dans la page Desktop.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function DesktopAuthorizePage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen bg-zinc-950" aria-busy="true" aria-label="Chargement de l’autorisation">
        <div className="mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-1 items-center gap-10 px-6 py-10 sm:px-10 xl:grid-cols-[minmax(0,1.05fr)_minmax(380px,.95fr)] xl:gap-20 xl:px-20 xl:py-14">
          <section className="w-full max-w-2xl space-y-5">
            <div className="twichify-skeleton h-8 w-36 rounded-lg" />
            <div className="twichify-skeleton h-4 w-56 rounded" />
            <div className="twichify-skeleton h-12 w-4/5 rounded-xl" />
            <div className="twichify-skeleton h-24 rounded-2xl" />
            <div className="twichify-skeleton h-12 rounded-xl" />
          </section>
          <aside className="hidden space-y-5 border-l border-white/[0.07] py-8 pl-10 xl:block">
            <div className="twichify-skeleton h-11 w-11 rounded-xl" />
            <div className="twichify-skeleton h-6 w-3/4 rounded" />
            <div className="twichify-skeleton h-20 rounded-xl" />
            <div className="twichify-skeleton h-20 rounded-xl" />
          </aside>
        </div>
      </main>
    }>
      <AuthorizeContent />
    </Suspense>
  );
}
