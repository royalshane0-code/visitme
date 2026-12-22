# VISITME Security and Safety

## Current truth

The Stage 1 experience is a labeled demo. Its sample interactions live in browser memory and do not provide account security, guardian authorization or persistent moderation. No child account or real-world visit flow is represented as complete.

## Required production controls

- Supabase Auth with email confirmation behavior chosen deliberately before release.
- Server-enforced age group and guardian relationship checks.
- Child profiles private by default and excluded from unrestricted adult discovery.
- No adult-initiated private contact with children.
- No child-controlled physical meeting arrangement.
- Column restrictions for role, moderation, approval, verification and audit fields.
- Private storage paths with signed access and no public child media.
- Generic user-facing errors for sensitive operations.
- Atomic, auditable approval transitions for connections and visits.
- Report and block actions available from relevant profile and connection surfaces.
- No collection of identity documents until an approved verification provider and retention policy exist.

## Threat model priorities

1. Unauthorized profile or media access.
2. Guardian impersonation or access to an unrelated child.
3. Adult-to-minor discovery or contact.
4. Client-side manipulation of connection or visit status.
5. Sensitive data leakage through search, errors, logs or public storage.
6. Unsafe visit arrangements without mutual approval.

Every release should validate these boundaries with policy tests and adversarial permission checks, not only UI checks.
