# VISITME

**Discover people. Explore places. Experience life.**

VISITME is a friendly, safety-first social discovery experience for finding people, places and shared interests. This repository currently contains the responsive Stage 1 application foundation.

> **AI/team coordination:** Before changing shared features, read [AI-TEAM-HANDOVER.md](./AI-TEAM-HANDOVER.md). It records the current implementation, shared files, production database/Edge Function contracts, security boundaries, testing notes and the required coordination process. This handover is the current implementation reference; older setup notes below may describe the initial demo baseline.

## Current status

This repository has progressed beyond the initial demo baseline. The current working branch includes connected Supabase authentication, a production-backed Home feed, server-protected post/comment workflows and unique post views. See [AI-TEAM-HANDOVER.md](./AI-TEAM-HANDOVER.md) for the precise current feature map and safety contracts.

### Connected and implemented

- Supabase email/password authentication and persistent sessions
- Home-integrated feed with text and compressed image posts
- Server-side post publishing/edit moderation and idempotent retry protection
- Likes, comments and threaded replies through protected workflows
- Moderation-backed comment/post submission and private audit records
- Unique post views, visible to signed-in members who can access each post
- Private post-media storage and signed delivery for visible posts
- Responsive Home, People, Places and Connections areas, with some discovery/profile workflows still being developed

### Still requires implementation or end-to-end verification

- Complete database-backed profile, connection, group, visit, report and block workflows across every screen
- Full messaging and group experience testing with multiple real accounts
- Guardian-linked child accounts and age verification, if retained in final product scope
- Verified place data, maps and any external place-provider integration
- Full end-to-end responsive testing across a range of real phones and tablets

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

See the supporting documents for product scope, architecture, database planning, safety decisions, testing and deployment preparation.
