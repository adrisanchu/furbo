CREATE TABLE "player_skill_nudges" (
	"match_id" uuid NOT NULL,
	"rater_id" uuid NOT NULL,
	"rated_id" uuid NOT NULL,
	"skill" "skill" NOT NULL,
	"step" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_skill_nudges_match_id_rater_id_rated_id_skill_pk" PRIMARY KEY("match_id","rater_id","rated_id","skill"),
	CONSTRAINT "player_skill_nudges_step_range" CHECK ("player_skill_nudges"."step" between -2 and 2 and "player_skill_nudges"."step" <> 0),
	CONSTRAINT "player_skill_nudges_not_self" CHECK ("player_skill_nudges"."rater_id" <> "player_skill_nudges"."rated_id")
);
--> statement-breakpoint
CREATE TABLE "player_skill_shifts" (
	"match_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"skill" "skill" NOT NULL,
	"delta" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_skill_shifts_match_id_user_id_skill_pk" PRIMARY KEY("match_id","user_id","skill")
);
--> statement-breakpoint
ALTER TABLE "player_skill_nudges" ADD CONSTRAINT "player_skill_nudges_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_nudges" ADD CONSTRAINT "player_skill_nudges_rater_id_users_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_nudges" ADD CONSTRAINT "player_skill_nudges_rated_id_users_id_fk" FOREIGN KEY ("rated_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_shifts" ADD CONSTRAINT "player_skill_shifts_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_skill_shifts" ADD CONSTRAINT "player_skill_shifts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_skill_nudges_rated_idx" ON "player_skill_nudges" USING btree ("rated_id");--> statement-breakpoint
CREATE INDEX "player_skill_shifts_user_idx" ON "player_skill_shifts" USING btree ("user_id");