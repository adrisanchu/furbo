CREATE TYPE "public"."skill" AS ENUM('att', 'tec', 'sta', 'def', 'pow', 'spd');--> statement-breakpoint
CREATE TABLE "player_skill_votes" (
	"match_id" uuid NOT NULL,
	"rater_id" uuid NOT NULL,
	"rated_id" uuid NOT NULL,
	"skill" "skill" NOT NULL,
	"score" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_skill_votes_match_id_rater_id_rated_id_skill_pk" PRIMARY KEY("match_id","rater_id","rated_id","skill"),
	CONSTRAINT "player_skill_votes_score_range" CHECK ("player_skill_votes"."score" between 1 and 5),
	CONSTRAINT "player_skill_votes_not_self" CHECK ("player_skill_votes"."rater_id" <> "player_skill_votes"."rated_id")
);
--> statement-breakpoint
ALTER TABLE "player_skill_votes" ADD CONSTRAINT "player_skill_votes_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_votes" ADD CONSTRAINT "player_skill_votes_rater_id_users_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_votes" ADD CONSTRAINT "player_skill_votes_rated_id_users_id_fk" FOREIGN KEY ("rated_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_skill_votes_rated_idx" ON "player_skill_votes" USING btree ("rated_id");--> statement-breakpoint
-- Nobody rates themselves any more: drop existing self-ratings before the check.
DELETE FROM "player_ratings" WHERE "rater_id" = "rated_id";--> statement-breakpoint
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_not_self" CHECK ("player_ratings"."rater_id" <> "player_ratings"."rated_id");