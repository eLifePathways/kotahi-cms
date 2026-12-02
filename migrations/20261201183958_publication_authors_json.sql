-- authors was a string of names joined with ", ". Each name becomes an
-- author as splitAuthorName (shared/utils.ts) splits it: the last word is the
-- last name, and any words before it the first name. The next sync replaces
-- these with Kotahi's own authors, with their ORCID iDs and affiliations.
ALTER TABLE "publications" ADD COLUMN "authors_json" jsonb;--> statement-breakpoint
UPDATE "publications" SET "authors_json" = (
	SELECT coalesce(
		jsonb_agg(
			jsonb_strip_nulls(jsonb_build_object(
				'firstName', nullif(regexp_replace("names"."name", '\s*\S+$', ''), ''),
				'lastName', substring("names"."name" from '\S+$')
			))
			ORDER BY "names"."position"
		),
		'[]'::jsonb
	)
	FROM (
		SELECT btrim(regexp_replace("part", '\s+', ' ', 'g')) AS "name", "position"
		FROM unnest(string_to_array("publications"."authors", ',')) WITH ORDINALITY AS "parts"("part", "position")
	) AS "names"
	WHERE "names"."name" <> ''
);--> statement-breakpoint
ALTER TABLE "publications" DROP COLUMN "authors";--> statement-breakpoint
ALTER TABLE "publications" RENAME COLUMN "authors_json" TO "authors";--> statement-breakpoint
ALTER TABLE "publications" ALTER COLUMN "authors" SET NOT NULL;
