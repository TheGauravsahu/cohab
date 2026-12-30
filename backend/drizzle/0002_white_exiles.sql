CREATE TABLE "platform_admin_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"action_type" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"room_id" uuid,
	"details_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_admins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "duty_swaps" DROP CONSTRAINT "duty_swaps_assignment_id_task_assignments_id_fk";
--> statement-breakpoint
ALTER TABLE "task_swap_requests" DROP CONSTRAINT "task_swap_requests_requester_assignment_id_task_assignments_id_fk";
--> statement-breakpoint
ALTER TABLE "task_swap_requests" DROP CONSTRAINT "task_swap_requests_target_assignment_id_task_assignments_id_fk";
--> statement-breakpoint
ALTER TABLE "duty_swaps" ALTER COLUMN "assignment_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ALTER COLUMN "requester_assignment_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ALTER COLUMN "target_assignment_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_admin_audit_logs" ADD CONSTRAINT "platform_admin_audit_logs_admin_id_platform_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."platform_admins"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_admin_audit_logs" ADD CONSTRAINT "platform_admin_audit_logs_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_admin_sessions" ADD CONSTRAINT "platform_admin_sessions_admin_id_platform_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."platform_admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_admin_audit_room_created_idx" ON "platform_admin_audit_logs" USING btree ("room_id","created_at");--> statement-breakpoint
CREATE INDEX "platform_admin_audit_created_idx" ON "platform_admin_audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_admin_sessions_token_uidx" ON "platform_admin_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "platform_admin_sessions_admin_idx" ON "platform_admin_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_admins_username_uidx" ON "platform_admins" USING btree ("username");--> statement-breakpoint
ALTER TABLE "duty_swaps" ADD CONSTRAINT "duty_swaps_assignment_id_task_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_requester_assignment_id_task_assignments_id_fk" FOREIGN KEY ("requester_assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_swap_requests" ADD CONSTRAINT "task_swap_requests_target_assignment_id_task_assignments_id_fk" FOREIGN KEY ("target_assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE set null ON UPDATE no action;