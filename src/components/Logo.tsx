import Image from "next/image";

// Logo Twichify (fichier : public/logo.svg).
// Utilisable dans les composants serveur comme client.
export default function Logo({
  size = 40,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/logo.svg"
      unoptimized
      alt="Logo Twichify"
      width={size}
      height={size}
      priority
      className={`rounded-xl ${className}`}
    />
  );
}
