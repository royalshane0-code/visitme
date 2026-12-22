# VISITME Architecture

## Current foundation

- React and TypeScript provide the application interface.
- Vite provides the browser build.
- Tailwind is available for utility styling; the current foundation uses a small, explicit CSS token system for the branded visual language.
- Lucide provides accessible interface icons.
- The Stage 1 demo keeps its sample state in the page so it is easy to demonstrate without pretending it is persistent.

## Planned production layers

- Supabase Auth for email/password accounts and session persistence.
- PostgreSQL for profiles, relationships, permissions, connections, places, visits, reports, blocks and audit events.
- Row Level Security for every exposed table.
- Supabase Storage for private media with signed access.
- Edge Functions only where a server-side boundary is needed for moderation, verification or privileged workflow transitions.
- Generated TypeScript database types after the schema is finalized.

## Data flow rules

The browser may request data through the public Supabase client, but it must never decide whether a safety-sensitive action is allowed. Age group, guardian relationship, privacy, connection approval and visit authorization must be checked by database policies or server-side functions.

## Extension approach

The four current destinations are the stable product shell. Future account, guardian and visit screens should be added behind those destinations or the account area rather than creating a crowded primary menu.
