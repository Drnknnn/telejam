import { SignIn, SignOutButton, SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { LegalLinks } from "@/components/legal";
import { Logo } from "@/components/logo";
import { isBlocked } from "@/lib/roles";
import { safeNext } from "@/lib/safe-next";
import { signedInUser } from "@/server/auth";
import { clerkEnabled } from "@/server/env";
import { AuthProvider } from "./auth-provider";
import { When } from "./time";

interface Props {
  mode: "login" | "register";
  searchParams: Promise<{ next?: string }>;
}

export async function AuthPage({ mode, searchParams }: Props) {
  const next = safeNext((await searchParams).next);
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-end bg-lilac p-12 lg:flex">
        <p className="display text-7xl text-plum xl:text-8xl">
          Einer drückt Play.
          <br /> Alle jammen mit.
        </p>
      </div>
      <div className="flex flex-col justify-center px-6 py-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo />
          {clerkEnabled() ? <Clerk mode={mode} next={next} /> : <AuthForm mode={mode} next={next} />}
          <div className="mt-12">
            <LegalLinks />
          </div>
        </div>
      </div>
    </main>
  );
}

async function Clerk({ mode, next }: { mode: Props["mode"]; next: string }) {
  const who = await signedInUser();
  if (who && !isBlocked(who)) redirect(next);
  const link = (path: string) => `${path}?next=${encodeURIComponent(next)}`;
  return (
    <AuthProvider>
      {who ? (
        <>
          <h1 className="display mt-10 text-5xl">Konto gesperrt</h1>
          <p className="mt-6">
            {who.blockedUntil && (
              <>
                Gesperrt bis: <When iso={who.blockedUntil.toISOString()} />
                <br />
              </>
            )}
            Grund: {who.blockedReason}
          </p>
          <SignOutButton redirectUrl="/">
            <button className="btn btn-quiet mt-8">Abmelden</button>
          </SignOutButton>
        </>
      ) : (
        <>
          <div className="mt-10">
            {/* hash: Die Zwischenschritte brauchen so keine eigenen Seiten. */}
            {mode === "login" ? (
              <SignIn routing="hash" signUpUrl={link("/register")} fallbackRedirectUrl={next} signUpFallbackRedirectUrl={next} />
            ) : (
              <SignUp routing="hash" signInUrl={link("/login")} fallbackRedirectUrl={next} signInFallbackRedirectUrl={next} />
            )}
          </div>
          <p className="mt-6 text-sm text-muted">
            Mit einem neuen Konto bestätigst du, dass du mindestens 16 Jahre alt bist, und stimmst den{" "}
            <Link href="/nutzungsbedingungen" target="_blank" className="text-lilac underline">
              Nutzungsbedingungen
            </Link>{" "}
            und der{" "}
            <Link href="/datenschutz" target="_blank" className="text-lilac underline">
              Datenschutzerklärung
            </Link>{" "}
            zu.
          </p>
        </>
      )}
    </AuthProvider>
  );
}
