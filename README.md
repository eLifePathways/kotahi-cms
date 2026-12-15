# Kotahi CMS

A content management system for publishing work from
[Kotahi](https://github.com/eLifePathways/Kotahi). It pulls published
manuscripts and their reviews from Kotahi and presents them on a public
website, alongside pages the team edits in the CMS itself. One CMS can host
several groups, each with a site of its own.

## Features

- **Groups**: each group is a site at `/<slug>`, with its own content,
  settings and look, publishing from its own Kotahi group.
- **Public site**: home, about us, publications (with search) and each
  publication with its published reviews and decision, team, what we do and
  contact pages.
- **Kotahi sync**: imports the latest published version of every manuscript in
  a group's Kotahi group, including its images, maths, PDF and publishable
  review fields. It runs by itself when Kotahi publishes or unpublishes, if
  Kotahi is set up to call the CMS, and admins can run it at any time.
- **Admin panel**: create groups; per group, edit page headers, team members,
  "what we do" sections and publications, and its settings: name,
  description, contact details, favicon, logo, hero image, colours, fonts
  (any Google Font) and Kotahi connection, with warnings for colours that fail
  WCAG AA. Manage admin users.
- **Issue reporting**: a bug button on every page captures a screenshot and the
  browser console; admins triage reports and comment on them.
- **Analytics**: basic page-view and session tracking. Only full page loads
  are counted, so treat the figures as approximate.

## Tech stack

- **Client**: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui
  components on Radix, wouter for routing.
- **API**: tRPC 11 on Express 5, with TanStack Query on the client and
  superjson on both ends.
- **Database**: PostgreSQL with Drizzle ORM and Drizzle Kit migrations.
- **Validation**: Zod 4, including schemas generated from the database tables.
- **Files**: S3-compatible object storage; MinIO in development, as in Kotahi.

## Getting started

With Docker:

```bash
docker compose up
```

This starts the CMS with its own PostgreSQL database and MinIO (for files),
applies migrations and serves the site at http://localhost:5120. Client
changes hot-reload, and the server restarts when its code changes.
Every setting has a development default; put overrides in a `.env` file (see
[DEVELOPMENT.md](DEVELOPMENT.md#settings)).

Then sign in at `/login` as `admin` (password `admin`, or `ADMIN_PASSWORD`),
create a group under Admin → Manage Groups (connecting it to a Kotahi group),
and sync its publications under the group's Publications page. Its site is at
`/<slug>`.

To run it without Docker, see [DEVELOPMENT.md](DEVELOPMENT.md#without-docker).

## Scripts

| Script             | What it does                                                                      |
| ------------------ | --------------------------------------------------------------------------------- |
| `yarn dev`         | Applies migrations, then runs the server with Vite middleware and reloading.      |
| `yarn build`       | Builds the client into `dist/public` and bundles the server into `dist/index.js`. |
| `yarn start`       | Runs the built server in production mode.                                         |
| `yarn start:prod`  | Applies migrations, then `yarn start`. Used by the Docker image.                  |
| `yarn db:generate` | Generates a migration from changes to `shared/schema.ts`.                         |
| `yarn db:migrate`  | Applies pending migrations.                                                       |
| `yarn check`       | Type-checks the whole project.                                                    |

## Project structure

```
├── client/
│   ├── index.html
│   ├── public/             # Static files
│   └── src/
│       ├── App.tsx         # Routes and the tRPC/TanStack Query providers
│       ├── components/     # admin/, issue-report/, layout/, sections/, ui/
│       ├── hooks/
│       ├── lib/            # Query client, auth token helpers
│       ├── pages/          # Public pages, plus admin/ for the admin panel
│       └── utils/          # tRPC hooks and router types, error tracking
├── server/
│   ├── index.ts            # Express app: middleware, /api/trpc, Vite or static files
│   ├── appRouter.ts        # Every tRPC procedure
│   ├── trpc.ts             # Context (user from the JWT), public and admin procedures
│   ├── routes.ts           # REST: image upload, stored files, Kotahi's sync call
│   ├── file-storage.ts     # Files in S3 (MinIO in development)
│   ├── storage.ts          # Database access and seeding
│   ├── kotahi-sync.ts      # Pulls published manuscripts and reviews from Kotahi
│   ├── google-fonts.ts     # The Google Fonts catalogue and font checks
│   └── …                   # Auth, analytics, uploads, migrations, Vite set-up
├── shared/
│   ├── schema.ts           # Drizzle tables, Zod schemas and types
│   ├── queries.ts          # GraphQL queries sent to Kotahi
│   ├── website.ts          # A group's website settings: shape, defaults, fonts
│   └── utils.ts            # Includes slug rules and reserved slugs
├── migrations/             # Drizzle Kit SQL migrations
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): how the pieces fit together.
- [DEVELOPMENT.md](DEVELOPMENT.md): working on the code.
- [DEPLOYMENT.md](DEPLOYMENT.md): running it in production.
- [USER_GUIDE.md](USER_GUIDE.md): using the site and the admin panel.

## Licence

This project is proprietary and confidential. Unauthorised copying, transfer or
reproduction of the contents of this repository is prohibited. See
[LICENSE](LICENSE).

© 2026 [eLife Pathways](https://elifepathways.org). All rights reserved.
