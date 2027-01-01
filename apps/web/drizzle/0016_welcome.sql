ALTER TABLE "user" ADD COLUMN "welcomed_at" timestamp with time zone;--> statement-breakpoint
-- Aus „Dauerkino“ werden „Channels“. Von Admins selbst vergebene Titel bleiben.
UPDATE "user" SET "name" = 'TeleJam' || substr("name", 10), "display_username" = 'TeleJam' || substr("name", 10) WHERE "id" LIKE 'dauerkino-%' AND "name" LIKE 'Dauerkino %';--> statement-breakpoint
UPDATE "user" u SET "username" = 'channel.' || substr(u."id", 11) WHERE u."id" LIKE 'dauerkino-%' AND NOT EXISTS (SELECT 1 FROM "user" o WHERE o."username" = 'channel.' || substr(u."id", 11));--> statement-breakpoint
UPDATE "watch_sessions" SET "title" = 'TeleJam' || substr("title", 10) WHERE "id" LIKE 'dauerkino-%' AND "title" LIKE 'Dauerkino %';--> statement-breakpoint
UPDATE "cinemas" SET "title" = 'TeleJam' || substr("title", 10) WHERE "title" LIKE 'Dauerkino %';
