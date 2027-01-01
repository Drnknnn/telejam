CREATE TABLE "film_offers" (
	"tmdb_id" integer PRIMARY KEY NOT NULL,
	"netflix" text[] NOT NULL,
	"prime" text[] NOT NULL,
	"checked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "country" text;