# VISITME

**Discover people. Explore places. Experience life.**

VISITME is a friendly, safety-first social discovery experience for finding people, places and shared interests. This repository currently contains the responsive Stage 1 application foundation.

## Current status

### Operational in demo mode

- Responsive Home, People, Places and Connections areas
- VISITME visual identity using the supplied brand mark
- Desktop sidebar, mobile navigation and compact-screen layouts
- Search across sample people and places
- Interest and place-type filters
- Demo connection and saved-place interactions
- Notification, account and safety feedback states
- Accessible focus treatment, readable contrast and reduced-motion support

### Not connected yet

- Supabase Authentication and persistent sessions
- Real profile creation and editing
- Guardian-linked child accounts and age verification
- Database-backed connections, visits, reports and blocks
- Private media storage and moderation workflows
- Verified place data or maps

Sample interactions are intentionally local to the browser session and are not presented as saved production data.

## Getting started

Install dependencies, then use the project's normal Vite development workflow. The production bundle can be created with `npm run build`; type safety can be checked with `npm run typecheck`.

The VISITME Supabase project has been provisioned in the `eu-west-1` region. The frontend uses the public publishable key only; never place a Supabase secret or service-role key in browser code.

### Connect a local checkout

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL=https://eoglvwystpfmvmcyxjgk.supabase.co`.
3. Set `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable key from Supabase Dashboard → Project Settings → API Keys.
4. In Supabase Dashboard → Authentication → URL Configuration, set the local Site URL to `http://localhost:5173` and add `http://localhost:5173/**` to the redirect allow list.
5. Run `npm run dev`. Restart Vite after changing environment values.

The account menu now opens a Supabase email/password registration and sign-in panel. Supabase manages persistent sessions. New accounts receive a private profile row through the database Auth trigger.

### Connected data layer

Typed database access helpers are available for profiles, public profile discovery, connection requests, feed posts, comments, reactions, saved places, messages and private media uploads. The existing BASE V1 People, Connections and Places screens have not yet been switched over to those services. Do not treat their existing preview interactions as persisted data.

### Safety and release gates

Member discovery, connection workflows, group membership, messaging invitations and shared private-media delivery require end-to-end authorization and safety testing before they are enabled in the interface. Profile visibility defaults to private. Do not seed demo members or fake activity. Configure production Auth redirect URLs and a reliable custom SMTP provider before public signup.

## Product direction

The first release keeps the primary navigation deliberately small: Home, People, Places and Connections. Visit requests will be introduced as a controlled workflow with approval and safety states rather than unrestricted meeting or messaging.

See the supporting documents for product scope, architecture, database planning, safety decisions, testing and deployment preparation. Contributors and AI coding agents must also read [docs/TEAM_HANDOFF.md](docs/TEAM_HANDOFF.md) before changing profile, feed, navigation, shared API helpers, or related backend contracts.
