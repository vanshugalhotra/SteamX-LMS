# Request checks: permission, scope, entitlement

How the three checks on a request fit together and where a new rule goes. Rule details live in
[Access & scope](../access.md) and [Entitlements](../entitlements.md); this page only links to them.

## Adding a new endpoint

1. Choose the permission key with `@RequirePermission(...)` (or `@Public()` / `@AuthenticatedOnly()`);
   never add a role check in the controller.
2. Load the record through its `src/access/` rule (out of scope is 404).
3. Ask `src/entitlement/` about the record's state (course accessible, delivery writable, ...).
4. Use the 403/404/409 convention: [404 vs 403](../access.md#404-vs-403) and
   [reads hide, writes explain](../entitlements.md#error-convention-reads-hide-writes-explain).
5. Add a row to `ACCESS_MATRIX`, or a reasoned entry in `NO_RECORD_SCOPE`
   ([Access matrix](../access.md#access-matrix)).

## The three layers

| Layer       | Question                                 | Lives in                                     | Fails with                                                                                   |
| ----------- | ---------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Permission  | May this role call this action at all?   | `@RequirePermission` keys, `PermissionGuard` | 403                                                                                          |
| Scope       | May this actor touch this record?        | `src/access/`                                | 404 (403 when the actor's type may never touch it, e.g. a student on a delivery)             |
| Entitlement | Is this record usable now, whoever asks? | `src/entitlement/`                           | 403 `SUBSCRIPTION_EXPIRED`, 409 on writes, 404 on student reads, 401 for an inactive account |

**Order.** `AuthGuard` loads the account (401, including an inactive user or school) and
`PermissionGuard` checks the key (403); the full guard chain is in [Auth & tenancy](../auth-tenancy.md).
The service then loads the record through `src/access/` (404) and asks `src/entitlement/` about its
state (403/409/404), so failures come out as 401, 403, 404, then state errors.

## Where does this rule go?

- Depends on **who is asking** (their school, assignment, enrollment): scope, `src/access/`.
- Depends on the **state of a record or the subscription**, whoever asks: entitlement, `src/entitlement/`.
- Depends **only on the role**: a permission key.
- Used by **one feature only** (assignment editability, grading, asset file states): stays in that feature.

## Vocabulary

- **Active delivery assignment:** a `DeliveryTeacher` row with `removedAt = null`.
- **Managed student:** has an ACTIVE enrollment in an ACTIVE delivery where the teacher has an active
  delivery assignment; enrolling grants it, removing the enrollment ends it.
- **Enrollable student:** any ACTIVE student of the delivery's school; only for picking whom to enroll,
  with minimal fields (`enrollableStudentSelect`).
- **Visible template:** for a teacher, an ACTIVE template of the course of an ACTIVE delivery where they
  have an active delivery assignment.
- **Usable for writes:** the delivery is ACTIVE and its course is accessible today
  (`DeliveryEntitlementService.assertDeliveryWritable`).
- **Activatable:** a delivery may be created or reactivated: school ACTIVE, course ACTIVE, course
  accessible, and active deliveries below the current cap (`getActivationBlocker`).

## Database backstop

DB triggers and constraints are the final authority; the TS checks give friendlier errors and must
agree with them. Which trigger pairs with which rule is in the
[rule catalog](../entitlements.md#rule-catalog).
