# VISITME Database Plan

This is a planned schema for the Supabase implementation. No production tables are claimed by the Stage 1 demo.

## Core relations

- `profiles`: one profile per authenticated account, with age group, approved display information, broad location, visibility and moderation status.
- `guardian_links`: a guardian-to-child relationship with approval status, timestamps and an auditable relationship history.
- `guardian_permissions`: explicit controls for discovery, content visibility, connections and visits.
- `interests` and `profile_interests`: normalized interest vocabulary and profile selections.
- `talents` and `profile_talents`: normalized talent vocabulary and profile selections.
- `connection_requests`: requester, recipient, status and age-safe workflow metadata.
- `places`: public, curated place records with broad location and moderation status.
- `visit_requests`: controlled requests with status, participants, place, proposed timing and safety checks.
- `visit_approvals`: guardian or required participant approvals for a visit request.
- `reports`: user, content or place reports with moderation status.
- `blocks`: directional or mutual blocks that prevent discovery and interaction.
- `security_audit_events`: append-only records for important permission and safety decisions.

All records use UUID identifiers and foreign keys. Sensitive account and verification data must not be placed in a publicly readable profile relation.

## Policy requirements

Every new exposed table must enable RLS and use separate policies for select, insert, update and delete. Policies must use `auth.uid()` and explicit ownership or relationship checks. Children must not appear in unrestricted adult discovery queries. Guardian access must be limited to an active, approved guardian link. Visit access must be limited to authorized participants and guardians.

The final migration must also grant only the privileges used by the application roles and include indexes for ownership, age-group filtering, connection participants, visit participants and moderation status.
