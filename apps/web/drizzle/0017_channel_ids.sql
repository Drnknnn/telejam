-- Aus „dauerkino-…“ wird „channel-…“, damit auch Links den neuen Namen tragen. Konto, Jam und Raum teilen sich die Kennung.
-- Die Verknüpfungen folgen ihr nicht von selbst: erst Kopien mit neuer Kennung, dann alles umhängen, dann die alten Zeilen löschen.
DO $$
DECLARE
  link record;
BEGIN
  UPDATE "user" SET "username" = "username" || '#alt', "email" = "email" || '#alt' WHERE "id" LIKE 'dauerkino-%';
  INSERT INTO "user"
    SELECT (jsonb_populate_record(u, jsonb_build_object('id', 'channel-' || substr(u."id", 11), 'username', replace(u."username", '#alt', ''), 'email', replace(u."email", '#alt', '')))).*
    FROM "user" u WHERE u."id" LIKE 'dauerkino-%';
  INSERT INTO "watch_sessions"
    SELECT (jsonb_populate_record(s, jsonb_build_object('id', 'channel-' || substr(s."id", 11), 'host_id', 'channel-' || substr(s."host_id", 11)))).*
    FROM "watch_sessions" s WHERE s."id" LIKE 'dauerkino-%';
  INSERT INTO "cinemas"
    SELECT (jsonb_populate_record(c, jsonb_build_object('id', 'channel-' || substr(c."id", 11)))).*
    FROM "cinemas" c WHERE c."id" LIKE 'dauerkino-%';

  FOR link IN
    SELECT k.conrelid::regclass AS tabelle, a.attname AS spalte
    FROM pg_constraint k
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
    WHERE k.contype = 'f'
      AND k.confrelid IN ('"user"'::regclass, 'watch_sessions'::regclass, 'cinemas'::regclass)
      AND k.conrelid NOT IN ('watch_sessions'::regclass, 'cinemas'::regclass)
  LOOP
    EXECUTE format('UPDATE %s SET %I = ''channel-'' || substr(%I, 11) WHERE %I LIKE ''dauerkino-%%''', link.tabelle, link.spalte, link.spalte, link.spalte);
  END LOOP;

  DELETE FROM "cinemas" WHERE "id" LIKE 'dauerkino-%';
  DELETE FROM "watch_sessions" WHERE "id" LIKE 'dauerkino-%';
  DELETE FROM "user" WHERE "id" LIKE 'dauerkino-%';
END $$;
