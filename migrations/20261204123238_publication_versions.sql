-- A publication was one row per manuscript, holding its latest version. It is
-- now one row per published version. A manuscript's existing row becomes its
-- version 1; the next sync numbers each version, sets kotahi_parent_id and adds
-- the versions it doesn't hold yet.
ALTER TABLE "publications" DROP CONSTRAINT "publications_group_id_kotahi_short_id_unique";--> statement-breakpoint
ALTER TABLE "publications" ADD COLUMN "kotahi_parent_id" uuid;--> statement-breakpoint
ALTER TABLE "publications" ADD COLUMN "version_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "publications" ALTER COLUMN "version_number" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "publications" ADD CONSTRAINT "publications_group_id_kotahi_manuscript_id_unique" UNIQUE("group_id","kotahi_manuscript_id");--> statement-breakpoint
-- Deferrable, which the schema can't express: the sync renumbers versions in
-- one statement, which may swap two versions' numbers along the way.
ALTER TABLE "publications" ADD CONSTRAINT "publications_group_id_kotahi_short_id_version_number_unique" UNIQUE("group_id","kotahi_short_id","version_number") DEFERRABLE INITIALLY IMMEDIATE;
