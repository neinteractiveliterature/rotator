ALTER TABLE "oauth2_providers" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "oauth2_providers" CASCADE;--> statement-breakpoint
DROP INDEX "users_provider_uid_index";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "provider";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "uid";