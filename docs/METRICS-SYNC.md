# Metrics Center: local-first storage and synchronization

## Scope and ownership

The mobile UI reads from SQLite only. Network requests never sit on the critical path of creating, editing, archiving, or deleting a record.

Each metric, period, and entry is assigned to the authenticated account ID. The API derives ownership from the verified access token; a client cannot submit an owner ID to access another account's data.

The current backend does not contain a household/workspace membership model. Consequently this contract synchronizes devices signed into the same account. It does not make metrics visible to other resident accounts in the same home. Shared-household access must be introduced as an explicit tenant and membership boundary, not inferred from RBAC roles.

The database migration assigns pre-existing rows without an owner to the first authenticated account on that installation. New records are always scoped to the currently authenticated account. When several accounts have previously shared one installation before this migration, their old rows cannot be reliably attributed because version 1 did not persist ownership; review those rows before enabling multiple accounts on the same local database.

## SQLite model

The local tables remain:
- \`metrics\`: metric definition and display configuration.
- \`metric_periods\`: active and closed tracking periods.
- \`metric_entries\`: opening, regular, and closing values.

Migration version 3 adds (building on the version 2 ownership/outbox tables):
- \`owner_user_id\`, \`server_revision\`, \`server_sequence\`, and \`deleted_at\` on each entity table.
- \`metric_sync_outbox\` for durable pending operations, payload snapshots, retry state, and conflict details.
- \`metric_sync_state\` for a separate pull cursor per account.
- \`metric_sync_control\` to suppress outbox triggers while applying remote snapshots.

SQLite triggers create an outbox operation in the same SQLite transaction as every insert, relevant update, or delete. An operation that has never been attempted (`attempts = 0`) may be coalesced to the latest full snapshot. Once an operation has been attempted, its ID and payload are immutable even if the HTTP response was lost. A subsequent local mutation is queued behind it with the next expected revision. This prevents a retry from receiving an old idempotency acknowledgement for a different payload.

## Wire contract

Base URL prefix: \`/api/v1\`.

All requests require \`Authorization: Bearer <access-token>\`.

- \`POST /metrics/sync/push\`: up to 100 operations per batch.
- \`GET /metrics/sync/pull?cursor=<sequence>&limit=250\`: ordered delta page, with \`hasMore\` and \`nextCursor\`.

Push operation:
- \`operationId\`: stable random identifier reused on retries.
- \`entityType\`: \`metric\`, \`period\`, or \`entry\`.
- \`entityId\`: stable client-generated ID.
- \`action\`: \`upsert\` or \`delete\`.
- \`baseRevision\`: expected server revision.
- \`payload\`: complete normalized snapshot for an upsert; omitted for delete.

Each operation returns one of:
- \`accepted\`: the server applied this operation.
- \`duplicate\`: the server already applied this exact operation ID.
- \`conflict\`: the entity has a different server revision; current server data is included.
- \`rejected\`: the payload or domain transition is invalid.

A failed HTTP request returns in-flight rows to \`pending\`; the same operation IDs are reused on retry. An accepted operation that lost its response can be recognized by the next pull using the revision and entity snapshot. A conflict or rejection remains visible until explicitly resolved.

## Revisions, ordering, and conflict handling

Every accepted server mutation increments the entity revision. A stale base revision never overwrites the server. Each account also has a monotonically increasing change sequence; timestamps are not used as a synchronization cursor.

The client always pulls before pushing, pushes in outbox order, then pulls again to observe server acknowledgements and remote updates. Remote snapshots are applied inside one SQLite transaction with outbox triggers suppressed. Applying a remote tombstone removes the local record graph and resolves queued descendant operations that became invalid because the parent was explicitly deleted.

Conflict resolution offers two explicit choices:
- Keep local: create a new operation ID, rebase it on the current server revision, and retain the local snapshot.
- Use server: resolve queued local operations and apply the current server snapshot (or deletion).

There is no silent last-write-wins policy.

## Deletion and lifecycle

Deleting a metric:
1. A SQLite before-delete trigger resolves descendant operations that are still pending and have never been attempted; these records have never been allowed to reach the server.
2. Operations with one or more previous attempts remain immutable and ordered ahead of the parent delete, because the server may already have accepted them even when the response was lost.
3. Deletes its local periods and entries through SQLite foreign-key cascades.
4. Leaves a durable metric delete operation in the outbox.
3. Creates a server tombstone for the metric and deletes server child periods/entries in the same MongoDB transaction.
4. Propagates the tombstone to other devices, which remove the local graph.

Deleting a period similarly cascades its entries. Deleting an entry creates an entry tombstone. Archiving a metric is a normal revisioned upsert that sets \`archivedAt\`; it is not a delete.

## Acceptance criteria

### Local-first guarantees
- [ ] Airplane mode does not block list, detail, create, edit, archive, period transition, or delete operations.
- [ ] A force-close immediately after a local save does not lose either the entity mutation or its outbox operation.
- [ ] App restart with no network loads the last local state without waiting for the API.
- [ ] SQLite mutations and outbox operations are committed atomically.
- [ ] Repeated edits while offline coalesce only operations that have never been attempted.
- [ ] Once an operation has been attempted, its operation ID and payload remain immutable; later local edits get a new operation ID and the next expected revision.

### Synchronization guarantees
- [ ] Repeated delivery of an accepted operation ID has no duplicate side effect.
- [ ] Repeated delivery of a conflicted operation ID returns the same conflict rather than converting it to success.
- [ ] A lost push response is recovered by retry or pull without duplicating an entity.
- [ ] Paged pulls advance the cursor monotonically and do not skip changes.
- [ ] Remote changes update SQLite without creating new outbox operations.
- [ ] A parent tombstone removes its dependent local graph and stale dependent outbox operations.
- [ ] A local edit concurrent with a remote edit is retained and presented as a resolvable conflict.
- [ ] A local delete concurrent with a remote edit is not silently accepted as a last-write-wins delete.

### Account isolation
- [ ] Every local query and mutation is scoped by the current authenticated account.
- [ ] Switching accounts never exposes another account's locally cached rows.
- [ ] The server derives owner identity from JWT claims, not request payloads.
- [ ] A forged entity ID or owner field cannot access another account's data.
- [ ] Pre-v2 local rows are assigned according to the documented legacy ownership rule.

### Domain and native interaction
- [ ] Counter entries cannot be edited to a value lower than the preceding value or higher than the following value.
- [ ] Closed periods remain immutable for new ordinary entries while historical entries may be edited.
- [ ] Opening/closing values and period transitions remain atomic.
- [ ] Entry actions are reachable using native long-press affordances on iOS and Android and remain accessible to screen readers.
- [ ] Loading, empty, offline, retry, conflict, and rejected states are distinguishable.

### Release and operations
- [ ] Backend unit, integration, and API authorization tests pass.
- [ ] Mobile typecheck and lint pass.
- [ ] iOS and Android device testing covers offline/reconnect, account switching, background/foreground, and conflict resolution.
- [ ] MongoDB runs as a replica set or sharded cluster before transactional sync is enabled.
- [ ] Run the backend migration before deploying the sync endpoints.
- [ ] Monitor rejected operations, conflict counts, sync latency, and outbox depth.

## Retention and deployment

The backend retains operation idempotency records for 90 days. The maximum supported offline interval must not exceed the retention window without an explicit full rebase procedure. MongoDB transactions require a replica set or sharded cluster. Run the migration before deploying the API and keep migration rollback procedures available.
