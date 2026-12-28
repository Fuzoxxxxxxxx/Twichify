import { Download } from "lucide-react";

// Dernière version publiée par GitHub Actions : l'adresse ne change pas d'une version à l'autre.
export const DESKTOP_DOWNLOAD_URL =
  "https://github.com/Fuzoxx/TwichifyDesktop/releases/latest/download/TwichifyDesktop-win-Setup.exe";

export default function DesktopDownload() {
  return (
    <div>
      <a
        href={DESKTOP_DOWNLOAD_URL}
        className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300"
      >
        <Download size={16} aria-hidden="true" />
        Télécharger pour Windows
      </a>
      <p className="mt-3 max-w-md text-xs leading-relaxed text-zinc-500">
        Gratuit, Windows 10 ou 11 en 64 bits. L&apos;application se met à jour toute seule. L&apos;installateur n&apos;est pas
        encore signé : si Windows SmartScreen s&apos;affiche, choisissez « Informations complémentaires » puis « Exécuter
        quand même ».
      </p>
    </div>
  );
}
