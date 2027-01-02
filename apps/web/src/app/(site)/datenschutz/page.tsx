import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { LegalPage, OperatorAddress } from "@/components/legal";
import { clerkEnabled, discordEnabled, iceServers, operator } from "@/server/env";

export const metadata: Metadata = { title: "Datenschutz" };

export default async function Page() {
  await connection();
  const { hoster } = operator();
  const clerk = clerkEnabled();
  const relay = iceServers().length > 1;
  return (
    <LegalPage title="Datenschutz" updated="1. Januar 2027">
      <p>
        TeleJam zeigt keine eigene Werbung und nutzt keine Analyse-Dienste. Hier steht, welche Daten wir verarbeiten, wozu und
        wie lange.
      </p>

      <h2>Verantwortlich</h2>
      <OperatorAddress />

      <h2>Dein Konto</h2>
      <p>
        Wir speichern Nutzername, {!clerk && "E-Mail-Adresse, dein Passwort in verschlüsselter Form (als Hash) "}und den Zeitpunkt, zu dem du den
        Nutzungsbedingungen zugestimmt hast. Freiwillig sind Anzeigename, Bild, Profiltext, Farbe und Land. Dein Land und deine
        E-Mail-Adresse sehen andere Nutzer nicht. Ohne diese Daten können wir das Konto nicht führen (Art. 6 Abs. 1 b DSGVO).
      </p>

      <h2>Anmeldung und Server</h2>
      {clerk ? (
        <>
          <p>
            Registrierung und Anmeldung übernimmt in unserem Auftrag Clerk, Inc. aus den USA. Clerk speichert E-Mail-Adresse,
            Nutzername und Passwort (als Hash) und bei jeder Anmeldung IP-Adresse und Angaben zu Browser und Gerät, um Missbrauch zu
            erkennen (Art. 6 Abs. 1 b und f DSGVO). Clerk ist nach dem EU-US-Datenschutzrahmen zertifiziert. Damit du angemeldet
            bleibst, lädt dein Browser auf unseren Seiten auch Programmteile von Clerk. Löschst du dein Konto, löschen wir es auch
            dort. Mehr steht in der{" "}
            <a href="https://clerk.com/legal/privacy" target="_blank" rel="noreferrer">
              Datenschutzerklärung von Clerk
            </a>
            .
          </p>
          <p>
            Meldest du dich mit Google an, bekommt Clerk von Google deinen Namen, deine E-Mail-Adresse und dein Profilbild. Google
            erfährt dabei, dass du TeleJam nutzt. Dein Google-Passwort sehen weder wir noch Clerk. Du kannst dich genauso gut mit
            E-Mail und Passwort anmelden. Mehr steht in der{" "}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
              Datenschutzerklärung von Google
            </a>
            .
          </p>
        </>
      ) : (
        <p>
          Bei jeder Anmeldung speichern wir IP-Adresse und Browserkennung, um Missbrauch zu erkennen (Art. 6 Abs. 1 f DSGVO). Eine
          Anmeldung läuft nach sieben Tagen ohne Besuch ab, danach löschen wir den Eintrag innerhalb eines Tages.
        </p>
      )}
      <p>
        {hoster ? (
          <>Unser Server steht bei {hoster}. Der Anbieter verarbeitet die Daten in unserem Auftrag.</>
        ) : (
          <span className="text-[#f5d565]">Hier fehlt noch der Hosting-Anbieter (OPERATOR_HOSTER).</span>
        )}
      </p>

      <p>
        Alle Aufrufe laufen über das Netz von Cloudflare, Inc. aus den USA. Cloudflare wehrt in unserem Auftrag Angriffe ab und
        verarbeitet dafür deine IP-Adresse und technische Angaben zum Aufruf (Art. 6 Abs. 1 f DSGVO). Auch Cloudflare ist nach dem
        EU-US-Datenschutzrahmen zertifiziert. Wir selbst führen kein Protokoll darüber, wer welche Seite aufruft.
      </p>
      <p>
        Jeden Tag sichern wir die Datenbank und heben die Sicherungen 14 Tage auf. So lange können gelöschte Daten dort noch stehen,
        danach sind sie auch dort weg (Art. 6 Abs. 1 f DSGVO).
      </p>

      <h2>Jams und Chat</h2>
      <p>
        Wir speichern Jams (gemeinsame Filmabende), die du planst oder denen du zusagst, wem du folgst und deine Chatnachrichten. Andere Teilnehmer
        sehen deine Nachrichten, deinen Namen und dein Bild. Jams, Nachrichten und Zusagen bleiben, bis du sie löschst, der Host
        seinen Jam oder sein Konto entfernt oder du dein Konto löschst (Art. 6 Abs. 1 b DSGVO). In den Channels löschen wir
        Nachrichten, die älter als ein Tag sind, beim nächsten Filmwechsel.
      </p>
      <p>
        Host und Mods sehen im Kanal des Hosts deine letzten Nachrichten, auch von ihnen gelöschte, und bisherige Sperren samt
        Grund. Admins und Moderatoren von TeleJam sehen das in allen Chats, private Jams nur bei einer Meldung oder wenn sie dort
        selbst dabei sind. Ihre Eingriffe halten wir ein Jahr lang in einem Verlauf fest. So bleibt der Chat sicher (Art. 6 Abs. 1 f
        DSGVO).
      </p>

      {!discordEnabled() && (
        <>
          <h2>Webcam und Stimme des Hosts</h2>
          <p>
            Bild und Ton gehen {relay ? "möglichst " : ""}direkt vom Host an jeden Zuschauer. Wir speichern davon nichts. Damit die Verbindung klappt, tauschen
            beide Geräte ihre IP-Adressen aus: <strong>Host und Zuschauer können also gegenseitig ihre IP-Adresse sehen.</strong> Beim
            Aufbau fragt dein Browser einen Server von Google (stun.l.google.com) nach deiner öffentlichen Adresse, Google erfährt dabei
            deine IP-Adresse.{relay && " Klappt der direkte Weg nicht, leitet ein Vermittlungsserver Bild und Ton weiter, ohne sie zu speichern."} Mikrofon
            und Kamera gibt nur der Host frei, und nur auf Knopfdruck. Grundlage ist Art. 6 Abs. 1 b DSGVO.
          </p>
        </>
      )}

      {discordEnabled() && (
        <>
          <h2>Discord</h2>
          <p>
            Discord ist freiwillig. Verbindest du dein Konto, erfahren wir deine Kennung und deinen Namen bei Discord, speichern beides
            verschlüsselt und nehmen dich auf unseren Discord-Server auf. Wir nutzen sie nur, um dir den Ton der Jams zu geben. Unser Bot sieht dort, in welchem Sprachkanal du bist, und verschiebt dich zwischen
            unseren Räumen. Gespräche nehmen wir nicht auf. Für alles auf Discord gilt außerdem dessen Datenschutzerklärung. In den
            Einstellungen kannst du die Verbindung trennen, dann löschen wir beides sofort. Vom Server gehst du bei Discord selbst.
            Anbieter ist Discord, Inc. aus den USA. Grundlage ist Art. 6 Abs. 1 b DSGVO.
          </p>
          <p>
            Probleme mit dem Bot oder auf dem Server kannst du <Link href="/melden">hier melden</Link>.
          </p>
        </>
      )}

      <h2>YouTube</h2>
      <p>
        TeleJam nutzt die YouTube API Services. Der Player lädt erst, wenn du „Film öffnen“ oder einen Trailer anklickst oder beim
        Planen einen YouTube-Link einfügst. Dann bekommt Google deine IP-Adresse und Angaben zu deinem Gerät, kann Daten auf deinem Gerät speichern und Werbung zeigen, auch
        auf Servern in den USA. Grundlage ist deine Einwilligung durch diesen Schritt (Art. 6 Abs. 1 a DSGVO). Es gelten die{" "}
        <a href="https://www.google.com/policies/privacy" target="_blank" rel="noreferrer">
          Datenschutzerklärung von Google
        </a>{" "}
        und die{" "}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          Nutzungsbedingungen von YouTube
        </a>
        . Vorschaubilder und Filmposter lädt unser Server, dabei gehen keine Daten von dir an Google oder TMDB.
      </p>

      <h2>Streamingdienste und das Plugin</h2>
      <p>
        Bei Netflix und Prime Video laufen Filme über dein eigenes Konto, ebenso YouTube-Videos, die nur auf der Seite von YouTube
        laufen dürfen. Das Browser-Plugin ist nur auf den Seiten von Netflix, Prime Video, Amazon, YouTube und TeleJam aktiv. Auf
        YouTube wartet es, bis du in einem Jam bist, und greift nur beim Film dieses Jams ein. An uns sendet es während eines Jams, ob der Film läuft, und beim Host dazu die Filmstelle und den Link
        zum Film. Deine Zugangsdaten und dein Verlauf bei den Diensten bleiben uns unbekannt.
      </p>

      <h2>Cookies</h2>
      <ul>
        <li>Anmeldung: hält dich angemeldet.</li>
        <li>Zeitzone: für richtige Tage und Uhrzeiten. Sie schlägt auch dein Land vor, solange du keines gewählt hast.</li>
        <li>Leiste: merkt sich, ob du sie eingeklappt hast.</li>
      </ul>
      <p>Alle drei sind für Funktionen nötig, die du nutzt. Cookies zu Werbung oder Analyse setzen wir nicht.</p>

      <h2>Teilen, GitHub und Ko-fi</h2>
      <p>
        Erst wenn du im Teilen-Menü einen Dienst wie WhatsApp oder einen Link zu GitHub oder Ko-fi anklickst, öffnet sich dessen Seite.
        Vorher gehen keine Daten dorthin. Unterstützt du uns über Ko-fi, erfahren wir, was du dort angibst, zum Beispiel Name, Betrag
        und Nachricht. Mit deinem Konto bei TeleJam verknüpfen wir das nicht.
      </p>

      <h2>Meldungen</h2>
      <p>
        Meldest du einen Inhalt, speichern wir deine Angaben, den gemeldeten Inhalt und unsere Entscheidung. Das schreibt das Gesetz
        über digitale Dienste vor (Art. 6 Abs. 1 c DSGVO). Sechs Monate nach der Entscheidung löschen wir den Vorgang. Wer dich oder
        deine Inhalte gemeldet hat, sagen wir nicht.
      </p>

      <h2>Deine Rechte</h2>
      <p>
        Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und die Herausgabe deiner Daten verlangen, Einwilligungen
        widerrufen und einer Verarbeitung aus berechtigtem Interesse widersprechen. Eine E-Mail an die Adresse oben genügt. Dein
        Konto löschst du selbst in den <Link href="/einstellungen#loeschen">Einstellungen</Link>. Außerdem kannst du dich bei einer
        Datenschutz-Aufsichtsbehörde beschweren.
      </p>
    </LegalPage>
  );
}
