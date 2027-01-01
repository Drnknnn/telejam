import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="display text-7xl">Filmriss</h1>
        <p className="mt-4 text-lg text-muted">Diese Seite gibt es nicht oder nicht mehr.</p>
        <Link href="/" className="btn btn-primary mt-8">
          Zum Programm
        </Link>
      </div>
    </main>
  );
}
