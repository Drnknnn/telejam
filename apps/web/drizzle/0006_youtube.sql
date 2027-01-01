ALTER TABLE "watch_sessions" ALTER COLUMN "film_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "film_offers" ADD COLUMN "youtube" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Ein reiner Zwischenspeicher. Ohne Leeren gälte jeder bekannte Film einen Tag lang als nicht bei YouTube verfügbar.
DELETE FROM "film_offers";
