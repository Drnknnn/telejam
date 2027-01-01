CREATE TABLE "cinema_films" (
	"id" serial PRIMARY KEY NOT NULL,
	"cinema_id" text NOT NULL,
	"position" integer NOT NULL,
	"video" text NOT NULL,
	"seconds" integer NOT NULL,
	"film_id" integer NOT NULL,
	"problem" text
);
--> statement-breakpoint
CREATE TABLE "cinemas" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"position" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"breaks" text[] DEFAULT '{}' NOT NULL,
	"current_id" integer,
	"ends_at" timestamp with time zone,
	"cursor" integer DEFAULT 0 NOT NULL,
	"next_id" integer
);
--> statement-breakpoint
CREATE TABLE "staff_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"by_id" text,
	"user_id" text,
	"action" text NOT NULL,
	"detail" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "blocked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cinema_films" ADD CONSTRAINT "cinema_films_cinema_id_cinemas_id_fk" FOREIGN KEY ("cinema_id") REFERENCES "public"."cinemas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cinema_films" ADD CONSTRAINT "cinema_films_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cinemas" ADD CONSTRAINT "cinemas_id_user_id_fk" FOREIGN KEY ("id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_log" ADD CONSTRAINT "staff_log_by_id_user_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_log" ADD CONSTRAINT "staff_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cinema_films_cinema_id_position_index" ON "cinema_films" USING btree ("cinema_id","position");--> statement-breakpoint
CREATE INDEX "staff_log_user_id_index" ON "staff_log" USING btree ("user_id");