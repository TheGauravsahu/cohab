CREATE TABLE "activity_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"actor_member_id" uuid,
	"action_type" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"summary" text NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"title" text NOT NULL,
	"event_type" text NOT NULL,
	"event_date" text NOT NULL,
	"subtitle" text
);
--> statement-breakpoint
CREATE TABLE "expense_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense_payers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"expense_id" uuid NOT NULL,
	"room_member_id" uuid NOT NULL,
	"paid_paise" bigint NOT NULL,
	CONSTRAINT "expense_payers_paid_positive_check" CHECK ("expense_payers"."paid_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "expense_splits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"expense_id" uuid NOT NULL,
	"room_member_id" uuid NOT NULL,
	"share_paise" bigint NOT NULL,
	CONSTRAINT "expense_splits_share_non_negative_check" CHECK ("expense_splits"."share_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"title" text NOT NULL,
	"amount_paise" bigint NOT NULL,
	"split_method" text NOT NULL,
	"occurred_at" text NOT NULL,
	"billing_month" text NOT NULL,
	"notes" text,
	"receipt_key" text,
	"is_archived" boolean DEFAULT false NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_by_member_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_amount_positive_check" CHECK ("expenses"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "holiday_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" text NOT NULL,
	"state_code" text DEFAULT 'ALL' NOT NULL,
	"year" integer NOT NULL,
	"holiday_date" text NOT NULL,
	"name" text NOT NULL,
	"holiday_type" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"room_member_id" uuid NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"private_note" text
);
--> statement-breakpoint
CREATE TABLE "member_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"room_member_id" uuid NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"role" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "room_members_role_check" CHECK ("room_members"."role" IN ('ROOM_HEAD', 'MEMBER'))
);
--> statement-breakpoint
CREATE TABLE "room_settings" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"currency_code" text DEFAULT 'INR' NOT NULL,
	"closing_day" integer DEFAULT 1 NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"country_code" text DEFAULT 'IN' NOT NULL,
	"state_code" text DEFAULT 'MH' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"room_member_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"from_member_id" uuid NOT NULL,
	"to_member_id" uuid NOT NULL,
	"amount_paise" bigint NOT NULL,
	"billing_month" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"settled_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settlements_amount_positive_check" CHECK ("settlements"."amount_paise" > 0),
	CONSTRAINT "settlements_distinct_members_check" CHECK ("settlements"."from_member_id" <> "settlements"."to_member_id")
);
--> statement-breakpoint
CREATE TABLE "task_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"assigned_member_id" uuid NOT NULL,
	"assigned_date" text NOT NULL,
	"difficulty_points" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"completed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_swap_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"requester_assignment_id" uuid NOT NULL,
	"target_assignment_id" uuid NOT NULL,
	"requester_member_id" uuid NOT NULL,
	"target_member_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"idempotency_key" text NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"title" text NOT NULL,
	"difficulty_points" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "tasks_difficulty_positive_check" CHECK ("tasks"."difficulty_points" > 0)
);
--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_actor_member_id_room_members_id_fk" FOREIGN KEY ("actor_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_payers" ADD CONSTRAINT "expense_payers_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_payers" ADD CONSTRAINT "expense_payers_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_payers" ADD CONSTRAINT "expense_payers_room_member_id_room_members_id_fk" FOREIGN KEY ("room_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_splits" ADD CONSTRAINT "expense_splits_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_splits" ADD CONSTRAINT "expense_splits_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_splits" ADD CONSTRAINT "expense_splits_room_member_id_room_members_id_fk" FOREIGN KEY ("room_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_expense_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_member_id_room_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_availability" ADD CONSTRAINT "member_availability_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_availability" ADD CONSTRAINT "member_availability_room_member_id_room_members_id_fk" FOREIGN KEY ("room_member_id") REFERENCES "public"."room_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_credentials" ADD CONSTRAINT "member_credentials_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_credentials" ADD CONSTRAINT "member_credentials_room_member_id_room_members_id_fk" FOREIGN KEY ("room_member_id") REFERENCES "public"."room_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_settings" ADD CONSTRAINT "room_settings_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_room_member_id_room_members_id_fk" FOREIGN KEY ("room_member_id") REFERENCES "public"."room_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_member_id_room_members_id_fk" FOREIGN KEY ("from_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_to_member_id_room_members_id_fk" FOREIGN KEY ("to_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_assigned_member_id_room_members_id_fk" FOREIGN KEY ("assigned_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_requester_assignment_id_task_assignments_id_fk" FOREIGN KEY ("requester_assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_target_assignment_id_task_assignments_id_fk" FOREIGN KEY ("target_assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_requester_member_id_room_members_id_fk" FOREIGN KEY ("requester_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_target_member_id_room_members_id_fk" FOREIGN KEY ("target_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_logs_room_created_idx" ON "activity_logs" USING btree ("room_id","created_at");--> statement-breakpoint
CREATE INDEX "calendar_events_room_date_idx" ON "calendar_events" USING btree ("room_id","event_date");--> statement-breakpoint
CREATE UNIQUE INDEX "expense_categories_room_name_uidx" ON "expense_categories" USING btree ("room_id","name");--> statement-breakpoint
CREATE INDEX "expense_payers_room_expense_idx" ON "expense_payers" USING btree ("room_id","expense_id");--> statement-breakpoint
CREATE INDEX "expense_payers_member_idx" ON "expense_payers" USING btree ("room_member_id");--> statement-breakpoint
CREATE INDEX "expense_splits_room_expense_idx" ON "expense_splits" USING btree ("room_id","expense_id");--> statement-breakpoint
CREATE INDEX "expense_splits_member_idx" ON "expense_splits" USING btree ("room_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_room_idempotency_uidx" ON "expenses" USING btree ("room_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "expenses_room_month_idx" ON "expenses" USING btree ("room_id","billing_month","occurred_at");--> statement-breakpoint
CREATE INDEX "expenses_category_idx" ON "expenses" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "holiday_cache_lookup_idx" ON "holiday_cache" USING btree ("country_code","state_code","year");--> statement-breakpoint
CREATE INDEX "member_availability_room_dates_idx" ON "member_availability" USING btree ("room_id","start_date","end_date");--> statement-breakpoint
CREATE UNIQUE INDEX "member_credentials_username_uidx" ON "member_credentials" USING btree ("username");--> statement-breakpoint
CREATE UNIQUE INDEX "member_credentials_member_uidx" ON "member_credentials" USING btree ("room_member_id");--> statement-breakpoint
CREATE INDEX "member_credentials_room_idx" ON "member_credentials" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "room_members_room_active_idx" ON "room_members" USING btree ("room_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_token_hash_uidx" ON "sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "sessions_room_member_idx" ON "sessions" USING btree ("room_id","room_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "settlements_room_idempotency_uidx" ON "settlements" USING btree ("room_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "settlements_room_month_idx" ON "settlements" USING btree ("room_id","billing_month");--> statement-breakpoint
CREATE INDEX "task_assignments_room_date_idx" ON "task_assignments" USING btree ("room_id","assigned_date","status");--> statement-breakpoint
CREATE INDEX "task_assignments_member_idx" ON "task_assignments" USING btree ("assigned_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_swap_room_idempotency_uidx" ON "task_swap_requests" USING btree ("room_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "task_swap_room_status_idx" ON "task_swap_requests" USING btree ("room_id","status");--> statement-breakpoint
CREATE INDEX "tasks_room_active_idx" ON "tasks" USING btree ("room_id","is_active");