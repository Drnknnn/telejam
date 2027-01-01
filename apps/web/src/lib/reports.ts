export const REPORT_CATEGORIES = {
  hass: "Beleidigung, Hass oder Bedrohung",
  jugend: "Sexuelle Inhalte oder Jugendschutz",
  urheber: "Verletzung von Urheberrechten",
  spam: "Spam oder Betrug",
  andere: "Etwas anderes",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORIES;

/** none = kein Verstoß, messages = Nachrichten in der Session gelöscht, session = Session entfernt, block = Konto gesperrt */
export type ReportDecision = "none" | "messages" | "session" | "block";

export const DECISION_LABELS: Record<ReportDecision, string> = {
  none: "Kein Verstoß festgestellt",
  messages: "Nachrichten gelöscht",
  session: "Jam entfernt",
  block: "Konto gesperrt",
};
