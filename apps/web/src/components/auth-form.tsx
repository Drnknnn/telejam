"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useHydrated } from "@/lib/use-hydrated";

const ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-Mail oder Passwort stimmt nicht.",
  INVALID_USERNAME_OR_PASSWORD: "Name oder Passwort stimmt nicht.",
  USER_ALREADY_EXISTS: "Zu dieser E-Mail gibt es schon ein Konto.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Zu dieser E-Mail gibt es schon ein Konto.",
  USERNAME_IS_ALREADY_TAKEN: "Dieser Name ist schon vergeben.",
  INVALID_USERNAME: "Im Namen sind nur Buchstaben, Zahlen, Punkt und Unterstrich erlaubt.",
  USERNAME_TOO_SHORT: "Der Name braucht mindestens 3 Zeichen.",
  PASSWORD_TOO_SHORT: "Das Passwort braucht mindestens 8 Zeichen.",
  TERMS_REQUIRED: "Bitte stimme zuerst den Bedingungen zu.",
  INVALID_EMAIL: "Diese E-Mail-Adresse ist nicht gültig.",
};

export function AuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const register = mode === "register";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "").trim();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setError("");
    const login = get("login");
    const result = register
      ? await authClient.signUp.email({
          email: get("email"),
          password,
          name: get("username"),
          username: get("username"),
          terms: form.get("terms") === "on",
        } as Parameters<typeof authClient.signUp.email>[0])
      : login.includes("@")
        ? await authClient.signIn.email({ email: login, password })
        : await authClient.signIn.username({ username: login, password });
    if (result.error) {
      setError(
        ERRORS[result.error.code ?? ""] ??
          (result.error.code === "ACCOUNT_BLOCKED" ? result.error.message : undefined) ??
          (result.error.status === 429 ? "Zu viele Versuche. Warte kurz." : "Das hat nicht geklappt. Versuch es noch einmal."),
      );
      setBusy(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  const label = "mb-1.5 block text-sm font-semibold";
  return (
    <>
      <h1 className="display mt-10 text-5xl">{register ? "Konto erstellen" : "Anmelden"}</h1>
      {/* post, damit ein Passwort selbst ohne JavaScript nie in der Adresszeile landet */}
      <form method="post" onSubmit={submit} className="mt-8 space-y-5">
        {register ? (
          <>
            <div>
              <label htmlFor="username" className={label}>
                Name
              </label>
              <input
                id="username"
                name="username"
                required
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_.]+"
                title="Buchstaben, Zahlen, Punkt und Unterstrich"
                autoComplete="username"
                className="field"
              />
            </div>
            <div>
              <label htmlFor="email" className={label}>
                E-Mail
              </label>
              <input id="email" name="email" type="email" required autoComplete="email" className="field" />
            </div>
          </>
        ) : (
          <div>
            <label htmlFor="login" className={label}>
              E-Mail oder Name
            </label>
            <input id="login" name="login" required autoComplete="username" className="field" />
          </div>
        )}
        <div>
          <label htmlFor="password" className={label}>
            Passwort
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={register ? "new-password" : "current-password"}
            aria-describedby={register ? "password-hint" : undefined}
            className="field"
          />
          {register && (
            <p id="password-hint" className="mt-1.5 text-sm text-muted">
              Mindestens 8 Zeichen
            </p>
          )}
        </div>
        {register && (
          <label className="flex items-start gap-3 text-sm">
            <input name="terms" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-violet" />
            <span>
              Ich bin mindestens 16 Jahre alt und stimme den{" "}
              <Link href="/nutzungsbedingungen" target="_blank" className="text-lilac underline">
                Nutzungsbedingungen
              </Link>{" "}
              und der{" "}
              <Link href="/datenschutz" target="_blank" className="text-lilac underline">
                Datenschutzerklärung
              </Link>{" "}
              zu.
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-live/15 px-3 py-2 text-sm text-[#ff9ca1]">
            {error}
          </p>
        )}
        <button disabled={busy || !hydrated} className="btn btn-primary w-full py-3 text-base">
          {register ? "Konto erstellen" : "Anmelden"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {register ? "Schon dabei? " : "Noch kein Konto? "}
        <Link
          href={`/${register ? "login" : "register"}?next=${encodeURIComponent(next)}`}
          className="font-semibold text-lilac hover:underline"
        >
          {register ? "Anmelden" : "Konto erstellen"}
        </Link>
      </p>
    </>
  );
}
