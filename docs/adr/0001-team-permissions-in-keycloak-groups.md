---
status: proposed
---

# Team permissions live in Keycloak groups

Team-scoped permissions move from the `UserPermission` table to Keycloak groups (one group per team and team role under `/website/teams/<slug>/`), read from the token. Global permissions stay Keycloak realm roles. We chose groups over Keycloak Authorization Services (heavy, no wildcards) and over one group per permission (about 500 groups for permissions that mostly come in bundles), and we deliberately give people a fixed set of team roles instead of free-form permission combinations.

## Considered Options

- **Keep the table and add owner and staff on top:** smaller first step, but leaves two team permission systems.
- **Authorization Services:** fits per-user, per-team grants directly, but the policy model is more than 177 holders need.
- **Group per permission and team:** keeps today's data exactly, but the groups are mostly redundant bundles.
