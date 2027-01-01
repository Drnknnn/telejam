import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

export const dynamic = "force-dynamic";

/** Das Plugin fragt von einer anderen Adresse aus. Geheim ist hier nichts. */
const headers = { "Access-Control-Allow-Origin": "*" };

/** Für Docker, Proxy und Plugin: gesund ist der Server nur, wenn er auch die Datenbank erreicht. */
export async function GET() {
  try {
    // Ist die Datenbank weg, wartet eine Abfrage sonst, bis die Verbindung wieder steht.
    const timeout = new Promise<never>((_, reject) => setTimeout(reject, 3000, new Error("keine Antwort nach 3 Sekunden")).unref());
    await Promise.race([getDb().execute(sql`select 1`), timeout]);
    return Response.json({ status: "ok" }, { headers });
  } catch (error) {
    console.error("Health-Check: Datenbank nicht erreichbar:", error instanceof Error ? error.message : error);
    return Response.json({ status: "error" }, { status: 503, headers });
  }
}
