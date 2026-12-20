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

When a Supabase project is ready, copy `.env.example` to your local environment configuration and provide only the public browser connection values. Never place a service-role key in browser code.

## Product direction

The first release keeps the primary navigation deliberately small: Home, People, Places and Connections. Visit requests will be introduced as a controlled workflow with approval and safety states rather than unrestricted meeting or messaging.

See the supporting documents for product scope, architecture, database planning, safety decisions, testing and deployment preparation.
