-- is_active was nullable; a group without a value counts as active.
UPDATE "groups" SET "is_active" = true WHERE "is_active" IS NULL;--> statement-breakpoint
ALTER TABLE "groups" ALTER COLUMN "is_active" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "show_reviews_last" boolean DEFAULT false NOT NULL;
