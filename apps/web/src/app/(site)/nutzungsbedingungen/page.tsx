import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Nutzungsbedingungen" };

export default function Page() {
  return (
    <LegalPage title={"Nutzungs\u00adbedingungen"} updated="1. Januar 2027">
      <h2>Worum es geht</h2>
      <p>
        Auf TeleJam schaut ihr gemeinsam und zur gleichen Zeit Filme. So ein Filmabend heißt hier Jam. Die Filme selbst kommen immer von Netflix, Prime Video oder
        YouTube. TeleJam speichert und überträgt keine Filme und gehört zu keinem dieser Dienste. Wer TeleJam betreibt, steht im{" "}
        <Link href="/impressum">Impressum</Link>. Die Nutzung ist kostenlos. TeleJam ist
        eine Beta: Es kann haken, und Funktionen können sich ändern.
      </p>

      <h2>Dein Konto</h2>
      <ul>
        <li>Du bist mindestens 16 Jahre alt.</li>
        <li>Deine E-Mail-Adresse stimmt, und du gibst dein Passwort nicht weiter.</li>
        <li>
          Du kannst dein Konto jederzeit in den <Link href="/einstellungen#loeschen">Einstellungen</Link> löschen.
        </li>
      </ul>

      <h2>Filme und Dienste</h2>
      <ul>
        <li>Für Netflix und Prime Video braucht jeder ein eigenes Abo. Es gelten die Bedingungen und Altersfreigaben der Dienste.</li>
        <li>
          Schaust du YouTube-Videos auf TeleJam, stimmst du den{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
            Nutzungsbedingungen von YouTube
          </a>{" "}
          zu.
        </li>
        <li>Als Host zeigst du nur Videos, die rechtmäßig online stehen, und verlangst kein Geld fürs Mitschauen.</li>
        <li>Zeig in der Webcam keine Aufnahmen von Filmen und niemanden, der das nicht möchte.</li>
      </ul>

      <h2 id="chatregeln">Chatregeln</h2>
      <p>Das gilt auch für Namen, Profile, Jams und Webcam. Nicht erlaubt sind:</p>
      <ul>
        <li>Beleidigungen, Hass, Drohungen und Belästigung</li>
        <li>sexuelle, gewaltverherrlichende oder andere rechtswidrige Inhalte</li>
        <li>private Daten anderer Leute</li>
        <li>Spam, Betrug und Links zu illegalen Kopien</li>
        <li>absichtliche Spoiler</li>
      </ul>

      <h2>Moderation</h2>
      <p>
        Hosts und ihre Mods dürfen in ihrem Kanal Nachrichten löschen und Leute befristet oder dauerhaft im Chat sperren. Mitschauen
        geht trotzdem. Wer gesperrt ist, sieht im Chat Dauer und Grund.
      </p>
      <p>
        Admins und Moderatoren von TeleJam erkennst du an Krone oder Schild neben dem Namen. Sie löschen Nachrichten, entfernen Jams
        oder sperren Konten auf Zeit oder dauerhaft, wenn Inhalte gegen Gesetze oder diese Regeln
        verstoßen. Dabei berücksichtigen wir, wie schwer und wie häufig der Verstoß ist. Jede Entscheidung trifft ein Mensch, und die
        betroffene Person erfährt den Grund.
      </p>

      <h2>Melden und widersprechen</h2>
      <p>
        Verstöße kannst du <Link href="/melden">melden</Link>, auch ohne Konto. Bist du mit einer Entscheidung nicht einverstanden,
        schreib uns an die Adresse im <Link href="/impressum">Impressum</Link>. Wir prüfen sie dann noch einmal. Der Weg zu den
        Gerichten steht dir immer offen.
      </p>

      <h2>Deine Inhalte</h2>
      <p>
        Was du schreibst und hochlädst, gehört weiter dir. Du erlaubst uns nur, es auf TeleJam zu speichern und anderen
        Teilnehmern zu zeigen, bis du es löschst.
      </p>

      <h2>Der Code</h2>
      <p>
        TeleJam ist <Link href="/mitmachen">Open Source</Link>. Für den Code gilt allein die AGPL-3.0, für diese Webseite gelten diese Bedingungen.
      </p>

      <h2>Discord und Unterstützung</h2>
      <p>
        Auf unserem Discord-Server gelten zusätzlich die Regeln von Discord. Jams mitzuschneiden ist nicht erlaubt. Geld über Ko-fi ist
        freiwillig und kein Kauf, es gibt dafür keine Gegenleistung.
      </p>

      <h2>Verfügbarkeit und Haftung</h2>
      <p>
        TeleJam kann ausfallen, sich ändern oder eingestellt werden. Ob ein Film läuft, entscheiden allein die Dienste. Für Schäden
        haften wir unbeschränkt bei Vorsatz, grober Fahrlässigkeit und Verletzungen von Leben, Körper oder Gesundheit. Bei einfacher
        Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Pflichten und begrenzt auf den vorhersehbaren, typischen
        Schaden. Gesetzliche Ansprüche, etwa nach dem Produkthaftungsgesetz, bleiben unberührt.
      </p>

      <h2>Änderungen</h2>
      <p>
        Ändern wir diese Bedingungen wesentlich, bitten wir dich vorher erneut um Zustimmung. Es gilt deutsches Recht. Schutzrechte,
        die dir als Verbraucher in deinem Land zustehen, bleiben bestehen.
      </p>
    </LegalPage>
  );
}
