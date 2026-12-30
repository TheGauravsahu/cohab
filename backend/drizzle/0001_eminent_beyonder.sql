CREATE TABLE "duty_swaps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"duty_title" text NOT NULL,
	"duty_title_key" text NOT NULL,
	"difficulty_points" integer DEFAULT 1 NOT NULL,
	"debtor_member_id" uuid NOT NULL,
	"creditor_member_id" uuid NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"settled_assignment_id" uuid,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "duty_swaps_distinct_members_check" CHECK ("duty_swaps"."debtor_member_id" <> "duty_swaps"."creditor_member_id")
);
--> statement-breakpoint
ALTER TABLE "task_assignments" ADD COLUMN "swapped_from_member_id" uuid;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD COLUMN "swapped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_assignment_id_task_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_debtor_member_id_room_members_id_fk" FOREIGN KEY ("debtor_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_creditor_member_id_room_members_id_fk" FOREIGN KEY ("creditor_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_settled_assignment_id_task_assignments_id_fk" FOREIGN KEY ("settled_assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "duty_swaps_room_status_idx" ON "duty_swaps" USING btree ("room_id","status");--> statement-breakpoint
CREATE INDEX "duty_swaps_room_lookup_idx" ON "duty_swaps" USING btree ("room_id","debtor_member_id","creditor_member_id","duty_title_key","status");--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_swapped_from_member_id_room_members_id_fk" FOREIGN KEY ("swapped_from_member_id") REFERENCES "public"."room_members"("id") ON DELETE no action ON UPDATE no action;