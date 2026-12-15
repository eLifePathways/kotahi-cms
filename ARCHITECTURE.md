# Architecture

Kotahi CMS is one Node.js process that serves both the API and the React
client, backed by PostgreSQL. Publications and reviews come from Kotahi;
everything else is edited in the CMS.

One CMS serves any number of groups. Each group is a site of its own at
`/<slug>`, with its own content, settings and look, and publishes from one
Kotahi group. Admin users are shared by every group.

```
                    ┌──────────────────────── Express 5 (server/index.ts) ───────────────────────┐
                    │                                                                            │
 Browser ──────────►│  analytics middleware ─► /api/trpc  (appRouter)  ─► storage ─► Drizzle ────┼──► PostgreSQL
 (React, TanStack   │                          /api/upload, /uploads   ─► S3 (MinIO in dev)      │
  Query, tRPC)      │                          everything else         ─► Vite (dev) or          │
                    │                                                     dist/public (prod)     │
                    └───────────────────────────────┬──────────────────────────▲─────────────────┘
                                                    │ syncFromKotahi /         │ POST /api/kotahi/sync
                                                    │ kotahiGroups             │ (on publish and unpublish)
                                                    ▼                          │
                                             Kotahi GraphQL API ────────── Kotahi
```

The server also calls Google Fonts: for the catalogue behind the font search in
a group's settings (`googleFonts`), and to check a custom font exists before
saving it.

## Server

| File                                             | Role                                                                                                                                                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/index.ts`                                | Builds the Express app: JSON body parsing (50 MB, for screenshots), cookies, analytics, request logging, then `/api/trpc`, the REST upload route, and Vite or static files. Checks the database and seeds the first admin user on start-up. |
| `server/trpc.ts`                                 | tRPC set-up. `createContext` reads the `Authorization: Bearer` JWT and loads the user. `publicProcedure` is open; `adminProcedure` throws `UNAUTHORIZED` without a user.                                                                    |
| `server/appRouter.ts`                            | Every procedure, grouped in `//#region` blocks (see [API](#api)). Exports the `AppRouter` type the client imports.                                                                                                                          |
| `server/routes.ts`                               | `POST /api/upload` (multipart images, admin only), `POST /api/kotahi/sync` (called by Kotahi, see [Kotahi sync](#kotahi-sync)), stored files at `/uploads`, and a JSON 404 for any other `/api` path.                                      |
| `server/file-storage.ts`                         | Stores files in S3-compatible storage (MinIO in development) and serves them at `/uploads/<key>`.                                                                                                                                           |
| `server/google-fonts.ts`                         | The Google Fonts catalogue (cached for a day) and the check that a custom font exists.                                                                                                                                                      |
| `server/storage.ts`                              | All database reads and writes. Creating a group also seeds its settings rows and page headers, in one transaction (`seedDefaultsForGroup`).                                                                                                 |
| `server/kotahi-sync.ts`                          | Fetches a group's published manuscripts from Kotahi and upserts its publications and reviews, and schedules the syncs Kotahi asks for (`scheduleSyncFromKotahi`). Uses `manuscript-images.ts`, `manuscript-pdf.ts` and `manuscript-math.ts`. Also looks up a Kotahi group's name for a new group's default slug. |
| `server/auth.ts`, `server/middleware.ts`         | Password hashing (bcrypt), JWT signing and checking, and `requireAuth` for the upload route.                                                                                                                                                |
| `server/analytics.ts`, `server/analytics-api.ts` | Page-view tracking middleware, and the queries behind the analytics procedures.                                                                                                                                                             |
| `server/db.ts`, `server/migrate.ts`              | The Drizzle client, and the migration runner used by `yarn db:migrate`.                                                                                                                                                                     |
| `server/vite.ts`                                 | Vite middleware in development; static files and the SPA fallback in production.                                                                                                                                                            |

## API

Everything except the image upload and Kotahi's sync call is a tRPC procedure
at `/api/trpc`, with
superjson so dates and other types survive the trip. Inputs are validated with
Zod, mostly the `drizzle-zod` insert schemas from `shared/schema.ts`.

Conventions in `appRouter.ts`:

- Regions are sorted alphabetically, and procedures within a region in CRUD
  order: create, read, update (and reorder), delete.
- Names: a list is plural (`teamMembers`), a single item singular
  (`teamMember`), with variants such as `heroSectionByName`; mutations are
  `createX`, `updateX`, `reorderX`, `deleteX`.
- Inputs: creates take `{ data }`, updates `{ id, data }`, deletes `{ id }`.
  `createGroup` is the exception, taking the group's fields directly.
- Content belongs to a group: lists and lookups by anything but an id (name,
  slug, purpose, short id) take a `groupId`, and only return that group's
  rows. Lookups by id don't, as ids are unique. Updates can't move a row to
  another group.
- Errors are `TRPCError`s: `NOT_FOUND`, `BAD_REQUEST` (such as a reserved
  slug or an unknown font), `CONFLICT` (a duplicate username, or group name or
  slug), `PRECONDITION_FAILED` (Kotahi not configured), `BAD_GATEWAY` (Kotahi
  or Google Fonts failed). Only internal and gateway errors are logged.

| Region              | Public                                                                           | Admin                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| analytics           |                                                                                  | `analyticsDevices`, `analyticsPopularPages`, `analyticsTrafficSources`, `analyticsVisitors`, `resetAnalytics` |
| auth                | `login`                                                                          |                                                                                                               |
| group               | `group`, `groupBySlug`, `activeGroups`, `groupWebsite`                           | `createGroup`, `groups`, `updateGroup`, `googleFonts`                                                         |
| hero section        | `heroSectionByName`                                                              | `updateHeroSection`                                                                                           |
| issue comments      |                                                                                  | `createIssueComment`, `issueComments`, `updateIssueComment`, `deleteIssueComment`                             |
| issues              | `createIssue`                                                                    | `issues`, `issue`, `updateIssue`, `deleteIssue`                                                               |
| kotahi              |                                                                                  | `kotahiGroups`, `syncFromKotahi`                                                                              |
| publications        | `publications`, `publicationsTotalCount`, `publication`, `publicationAndReviews` |                                                                                                               |
| settings            |                                                                                  | `settingsByPurpose`, `updateSettings`                                                                         |
| team members        | `teamMembers`, `teamMember`                                                      | `createTeamMember`, `updateTeamMember`, `reorderTeamMembersForGroup`, `deleteTeamMember`                      |
| users               |                                                                                  | `createUser`, `users`, `user`, `updateUser`, `deleteUser`                                                     |
| what we do content  | `whatWeDoContentBySection`, `whatWeDoContent`                                    | `createWhatWeDoContent`, `updateWhatWeDoContent`, `reorderWhatWeDoContent`, `deleteWhatWeDoContent`           |
| what we do sections | `whatWeDoSections`, `whatWeDoSection`, `whatWeDoSectionBySlug`                   | `createWhatWeDoSection`, `updateWhatWeDoSection`, `deleteWhatWeDoSection`                                     |

Public procedures still behave differently for a signed-in admin where it
matters: team member emails, for example, are only returned to admins, and
`groupBySlug` only finds an inactive group for an admin.

`updateGroup` changes any part of a group but its slug, which is in every link
to it: the name, whether it's active, its website settings and its Kotahi
connection, all in one transaction. `groupWebsite` is the public half of
those settings: the description, contact details and look.

## Authentication

1. `login` checks the username and bcrypt hash and returns a JWT (signed with
   `JWT_SECRET`, expiring after `JWT_EXPIRES_IN`) and the user without its
   password.
2. The client keeps the token in `localStorage` (`cms_admin_token`) and sends
   it with every tRPC request.
3. `createContext` verifies it and loads the user; `adminProcedure` rejects the
   call if there is none.
4. If a request fails with `UNAUTHORIZED` while a token is stored, the client
   clears it and redirects to `/login`.

All users are administrators; there are no roles yet.

## Client

`client/src/App.tsx` sets up the tRPC client (`httpBatchLink` with superjson
and the auth header) inside TanStack Query, and the routes (wouter, with
nested routes):

| Path                                                          | What                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `/`                                                           | The active groups, each in its own look; straight to the group's site when there is only one.  |
| `/login`                                                      | Sign-in.                                                                                       |
| `/admin`, `/admin/manage`, `/admin/users`, `/admin/analytics` | Admin pages for the whole CMS.                                                                 |
| `/admin/:groupSlug/...`                                       | Admin pages for one group: its dashboard, team, publications, what we do, issues and settings. |
| `/:groupSlug/...`                                             | A group's public site.                                                                         |

Group slugs can't be `admin`, `analytics`, `login`, `manage` or `users`
(`reservedGroupSlugs` in `shared/utils.ts`), which those routes would hide.

- Under a `:groupSlug` route, `GroupProvider` (`client/src/hooks/use-group.tsx`)
  looks the group up by slug once; pages get it with `useGroup()` and pass its
  `id` as `groupId`. Links inside a nested route are relative to it; `~/`
  starts from the site root.

- Pages call `useTRPC()` and use `useQuery(trpc.x.queryOptions(input))` and
  `useMutation(trpc.x.mutationOptions(...))`. After a mutation they invalidate
  with `trpc.x.queryKey(input)` or `trpc.x.pathKey()`.
- Where a call is made outside a hook (bulk deletes, listing Kotahi's groups)
  they use `useTRPCClient()`.
- `RouterInputs` and `RouterOutputs` in `client/src/utils/trpc.ts` give the
  types of any procedure's input and output.
- All colours come from CSS variables in `client/src/index.css`; the defaults
  are Kotahi's green and grey. `GroupTheme` overrides them, with the fonts and
  favicon, from the group's settings, on the group's public and admin pages
  alike; the admin pages for the whole CMS use a dark grey primary instead
  (`client/src/lib/group-theme.ts`).
- Each page renders its `<title>` and description with `DocumentHead`, through
  React 19's head tags, so server rendering can output them unchanged. Render
  one per page.

## Data model

All tables use UUID primary keys and are defined in `shared/schema.ts`.
Publications, team members, what we do sections, page headers and settings
each belong to a group (`group_id`), and what's unique is unique per group: a
publication's short id, a section's slug, a page header's name.

| Table                                       | Holds                                                                                                                                                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groups`                                    | Each group: its name, slug, Kotahi group id and whether visitors can see it.                                                                                                                                   |
| `publications`                              | One row per Kotahi manuscript, keyed by its short id (stable across versions) and the id of the published version.                                                                                             |
| `reviews`                                   | Published reviews and decisions for a publication, with only the fields Kotahi allows to be published.                                                                                                         |
| `team_members`                              | People shown on the team page, in a sortable order.                                                                                                                                                            |
| `what_we_do_sections`, `what_we_do_content` | Tabbed sections and their ordered content blocks (text, heading, list, image).                                                                                                                                 |
| `hero_section_settings`                     | The title and description at the top of each page, by name.                                                                                                                                                    |
| `settings`                                  | JSON settings by purpose: `kotahi` (endpoint, Kotahi group, API key) and `general` (the website settings: description, contact details, images, colours and fonts; shape and defaults in `shared/website.ts`). |
| `users`                                     | Admin users.                                                                                                                                                                                                   |
| `issues`, `issue_comments`                  | Bug reports from the site, with an optional contact email, and admin comments.                                                                                                                                 |
| `page_views`, `sessions`                    | Analytics.                                                                                                                                                                                                     |

## Kotahi sync

`syncFromKotahi` syncs one group. It runs when an admin presses Admin →
Publications → Refresh Publications, or when Kotahi asks for it (see
[Sync on publish](#sync-on-publish)):

1. Reads the group's `kotahi` settings and sends the
   `manuscriptsPublishedSinceDate` query from `shared/queries.ts` to the
   endpoint, with the Kotahi group id. That id is kept on the group
   (`kotahi_group_id`) and, for now, copied into the settings.
2. Kotahi returns the latest published version of each manuscript, with only
   the review and decision fields whose form setting allows publishing.
3. For each manuscript, the CMS copies its images into file storage under
   `manuscripts/<Kotahi id>/` (Kotahi's own image links expire), renders LaTeX
   to SVG, and creates or updates the group's publication by short id. If
   Kotahi has made a print-ready PDF with Paged.js (a file tagged
   `printReadyPdf`), the newest one is copied there too, named after its Kotahi
   file id, and kept as the publication's `pdf_url`; the publication page offers
   it as **Download PDF**.
4. Reviews are matched by their Kotahi id: new ones are added, changed ones
   updated, and ones Kotahi no longer returns are removed. Reviews with no
   publishable fields are skipped.
5. Publications whose Kotahi version is no longer returned (unpublished in
   Kotahi) are deleted, with their images.

### Sync on publish

When a Kotahi group has a CMS endpoint (in Kotahi's configuration, Publishing
→ CMS → CMS endpoint), Kotahi calls `POST <endpoint>/api/kotahi/sync` with
`{ "groupId": "<Kotahi group id>" }` each time it publishes a manuscript, and
after it saves an unpublished one.

- The CMS answers straight away: `202` once a sync is scheduled for every CMS
  group linked to that Kotahi group, `400` if `groupId` isn't a UUID, `404` if
  no group uses it. Kotahi shows a failure as the "Publishing CMS" step of
  publishing, and retries only on `5xx` and `429`.
- The sync starts about 15 seconds later, as Kotahi saves some of what it
  publishes (a DOI, for example) after making the call. It reads the group's
  `kotahi` settings when it starts, and logs its result.
- Calls for a group that arrive while its sync is waiting share that sync, as
  every sync fetches all the group's published manuscripts. A sync that becomes
  due while the group's previous one is still running waits for it to finish.
- The call isn't authenticated and carries no data: at most, a forged call
  brings a sync forward, from the endpoint and with the API key set in the
  CMS.
- The schedule is held in memory, so a restart drops a waiting sync. The next
  publish or a manual Refresh Publications catches up.

## Files

Admin image uploads (`POST /api/upload`) and the images copied during the
Kotahi sync go through `server/file-storage.ts`, into S3-compatible storage,
as in Kotahi: MinIO in development, S3 or similar in production. The database
holds a path such as `/uploads/images/<uuid>.png`, and this server serves it by
streaming from the bucket, so the bucket can stay private and stored links
don't change if the bucket does.

## Migrations

`shared/schema.ts` is the source of truth. `yarn db:generate` writes a SQL
migration to `migrations/`, and `yarn db:migrate` applies pending ones; both
`yarn dev` and `yarn start:prod` run it first. Drizzle records applied
migrations in `drizzle.__drizzle_migrations`.
