CREATE TABLE "avatars" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "avatars_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "avatars" ADD CONSTRAINT "avatars_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "avatars" ("id", "user_id", "type", "data")
SELECT gen_random_uuid()::text, "id", substring("image" from '^data:([^;]+);'), decode(split_part("image", ',', 2), 'base64')
FROM "user" WHERE "image" ~ '^data:image/(webp|png|jpeg);base64,';--> statement-breakpoint
UPDATE "user" SET "image" = '/avatar/' || "avatars"."id" FROM "avatars" WHERE "avatars"."user_id" = "user"."id";--> statement-breakpoint
UPDATE "user" SET "image" = NULL WHERE "image" NOT LIKE '/avatar/%' AND "image" NOT LIKE '%/demo/avatar/%';
