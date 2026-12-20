# VISITME Deployment Preparation

## Current state

The project is ready for frontend build output, but it is not approved for public deployment and it is not connected to a production Supabase project in this Stage 1 foundation.

## Frontend hosting

The planned host is a Render Static Site. Configure the build from the repository's production build script and publish the generated Vite output directory. Add the two public Supabase browser connection settings only after the Supabase project is supplied.

## Before release

1. Create the Supabase project and apply reviewed migrations through the approved workflow.
2. Verify Auth settings, RLS policies, storage policies and required grants.
3. Generate and commit database types without credentials.
4. Configure a server-side verification/moderation boundary where needed.
5. Run the full test plan, including permission and age-safety checks.
6. Review privacy notices, retention rules and reporting operations.
7. Obtain explicit release approval before publishing publicly.

Never publish service-role keys, passwords, private user information or local environment files.
