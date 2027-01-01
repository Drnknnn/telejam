import { deDE } from "@clerk/localizations";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkKeys } from "@/server/env";

/** Stellt den Bausteinen von Clerk alles bereit. Beim eingebauten Login tut sie nichts. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const keys = clerkKeys();
  if (!keys) return children;
  return (
    <ClerkProvider
      // Erst zur Laufzeit gelesen, damit ein Schlüsselwechsel keinen neuen Build braucht.
      publishableKey={keys.publishableKey}
      signInUrl="/login"
      signUpUrl="/register"
      afterSignOutUrl="/"
      localization={deDE}
      telemetry={false}
      appearance={{
        // Die Farben aus packages/shared/src/theme.css. Clerk rechnet mit ihnen, deshalb keine CSS-Variablen.
        variables: {
          colorPrimary: "#8181f8",
          colorPrimaryForeground: "#150038",
          colorBackground: "#1c1c1c",
          colorForeground: "#e4e4ec",
          colorMuted: "#27262e",
          colorMutedForeground: "#a3a1b5",
          colorNeutral: "#e4e4ec",
          colorInput: "#121212",
          colorInputForeground: "#e4e4ec",
          colorDanger: "#ff9ca1",
          borderRadius: "0.75rem",
          fontFamily: "var(--font-figtree)",
        },
        elements: { cardBox: { width: "100%", boxShadow: "none" }, headerTitle: { fontFamily: "var(--font-gabarito)" } },
      }}
    >
      {children}
    </ClerkProvider>
  );
}
