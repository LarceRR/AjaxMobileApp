import type { SQLiteDatabase } from 'expo-sqlite';
import { ApiError, requestAuthenticated } from '../auth/api';

export type MetricsSyncState = 'idle' | 'syncing' | 'offline' | 'error';

export type MetricsSyncSummary = {
  pending: number;
  conflicts: number;
  rejected: number;
  lastSyncedAt: string | null;
  lastError: string | null;
};

type EntityType = 'metric' | 'period' | 'entry';
type OperationAction = 'upsert' | 'delete';

export type MetricsSyncConflict = {
  id: number;
  operation_id: string;
  owner_user_id: string;
  entity_type: EntityType;
  entity_id: string;
  action: OperationAction;
  base_revision: number;
  status: 'pending' | 'sending' | 'conflict' | 'rejected' | 'resolved';
  conflict_json: string | null;
  payload_json: string | null;
  last_error: string | null;
  attempts: number;
};

type SyncChange = {
  entityType: EntityType;
  entityId: string;
  revision: number;
  changeSequence: number;
  deletedAt: string | null;
  data: Record<string, unknown>;
};

type PullResponse = {
  changes: SyncChange[];
  nextCursor: number;
  hasMore: boolean;
  serverTime: string;
};

type PushResult = {
  operationId: string;
  entityType: EntityType;
  entityId: string;
  status: 'accepted' | 'duplicate' | 'conflict' | 'rejected';
  revision?: number;
  changeSequence?: number;
  current?: Record<string, unknown> | null;
  message?: string;
};

type PushResponse = {
  results: PushResult[];
  serverTime: string;
};

type OutboxRow = MetricsSyncConflict;

type AuthAccess = {
  getAccessToken: () => string | null;
  refreshSession: () => Promise<boolean>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function tableFor(type: EntityType): string {
  if (type === 'metric') return 'metrics';
  if (type === 'period') return 'metric_periods';
  return 'metric_entries';
}

async function authenticatedRequest<T>(
  path: string,
  auth: AuthAccess,
  options?: { method?: 'GET' | 'POST'; body?: unknown },
): Promise<T> {
  let accessToken = auth.getAccessToken();
  if (!accessToken) {
    const restored = await auth.refreshSession();
    accessToken = restored ? auth.getAccessToken() : null;
  }
  if (!accessToken) throw new ApiError(401, 'Сессия истекла. Войдите в аккаунт снова.');

  try {
    return await requestAuthenticated<T>(path, accessToken, options);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!(await auth.refreshSession())) throw error;
    const refreshedToken = auth.getAccessToken();
    if (!refreshedToken) throw error;
    return requestAuthenticated<T>(path, refreshedToken, options);
  }
}

async function assignLegacyRows(db: SQLiteDatabase, userId: string) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT OR IGNORE INTO metric_sync_state (owner_user_id) VALUES (?)', userId);
    await db.runAsync('UPDATE metrics SET owner_user_id = ? WHERE owner_user_id IS NULL', userId);
    await db.runAsync('UPDATE metric_periods SET owner_user_id = ? WHERE owner_user_id IS NULL', userId);
    await db.runAsync('UPDATE metric_entries SET owner_user_id = ? WHERE owner_user_id IS NULL', userId);
    await db.runAsync(
      "UPDATE metric_sync_outbox SET status = 'pending', last_error = NULL WHERE owner_user_id = ? AND status = 'sending'",
      userId,
    );
    await db.runAsync(
      "DELETE FROM metric_sync_outbox WHERE owner_user_id = ? AND status = 'resolved' AND id < (SELECT COALESCE(MAX(id), 0) - 2000 FROM metric_sync_outbox WHERE owner_user_id = ?)",
      userId,
      userId,
    );
  });
}

function payloadMatches(payloadJson: string | null, change: SyncChange): boolean {
  if (!payloadJson || change.deletedAt || !isRecord(change.data)) return false;
  let payload: unknown;
  try {
    payload = JSON.parse(payloadJson);
  } catch {
    return false;
  }
  if (!isRecord(payload)) return false;
  const ignored = new Set(['createdAt', 'updatedAt']);
  return Object.entries(payload).every(([key, value]) => {
    if (ignored.has(key)) return true;
    return JSON.stringify(value ?? null) === JSON.stringify(change.data[key] ?? null);
  });
}

async function updateServerMetadata(
  db: SQLiteDatabase,
  userId: string,
  type: EntityType,
  id: string,
  revision: number,
  sequence: number,
) {
  await db.runAsync(
    'UPDATE ' + tableFor(type) + ' SET server_revision = ?, server_sequence = ? WHERE id = ? AND owner_user_id = ?',
    revision,
    sequence,
    id,
    userId,
  );
}

async function applyRemoteSnapshot(
  db: SQLiteDatabase,
  userId: string,
  change: SyncChange,
) {
  const table = tableFor(change.entityType);
  if (change.deletedAt) {
    if (change.entityType === 'metric') {
      await db.runAsync(
        "UPDATE metric_sync_outbox SET status = 'resolved', last_error = NULL WHERE owner_user_id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected') AND ((entity_type = 'period' AND entity_id IN (SELECT id FROM metric_periods WHERE metric_id = ?)) OR (entity_type = 'entry' AND entity_id IN (SELECT id FROM metric_entries WHERE metric_id = ?)))",
        userId,
        change.entityId,
        change.entityId,
      );
    } else if (change.entityType === 'period') {
      await db.runAsync(
        "UPDATE metric_sync_outbox SET status = 'resolved', last_error = NULL WHERE owner_user_id = ? AND entity_type = 'entry' AND status IN ('pending', 'sending', 'conflict', 'rejected') AND entity_id IN (SELECT id FROM metric_entries WHERE period_id = ?)",
        userId,
        change.entityId,
      );
    }
    await db.runAsync(
      'DELETE FROM ' + table + ' WHERE id = ? AND owner_user_id = ?',
      change.entityId,
      userId,
    );
    return;
  }

  const data = change.data;
  if (!isRecord(data) || data.id !== change.entityId) {
    throw new Error('Сервер прислал некорректную запись метрик.');
  }

  const existing = await db.getFirstAsync<{ owner_user_id: string }>(
    'SELECT owner_user_id FROM ' + table + ' WHERE id = ? LIMIT 1',
    change.entityId,
  );
  if (existing && existing.owner_user_id !== userId) {
    throw new Error('Обнаружено совпадение ID между локальными аккаунтами. Данные не перезаписаны.');
  }

  if (change.entityType === 'metric') {
    await db.runAsync(
      'INSERT INTO metrics (id, name, mode, category_id, unit, precision, icon, color, aggregation, created_at, updated_at, archived_at, owner_user_id, server_revision, server_sequence, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, mode = excluded.mode, category_id = excluded.category_id, unit = excluded.unit, precision = excluded.precision, icon = excluded.icon, color = excluded.color, aggregation = excluded.aggregation, created_at = excluded.created_at, updated_at = excluded.updated_at, archived_at = excluded.archived_at, server_revision = excluded.server_revision, server_sequence = excluded.server_sequence, deleted_at = excluded.deleted_at WHERE metrics.owner_user_id = excluded.owner_user_id',
      change.entityId,
      String(data.name),
      String(data.mode),
      String(data.categoryId),
      String(data.unit),
      Number(data.precision),
      String(data.icon),
      String(data.color),
      String(data.aggregation),
      String(data.createdAt),
      String(data.updatedAt),
      data.archivedAt ? String(data.archivedAt) : null,
      userId,
      change.revision,
      change.changeSequence,
      null,
    );
    return;
  }

  if (change.entityType === 'period') {
    await db.runAsync(
      'INSERT INTO metric_periods (id, metric_id, title, reason, status, started_at, ended_at, location_label, meter_serial_number, transition_group_id, note, owner_user_id, server_revision, server_sequence, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET metric_id = excluded.metric_id, title = excluded.title, reason = excluded.reason, status = excluded.status, started_at = excluded.started_at, ended_at = excluded.ended_at, location_label = excluded.location_label, meter_serial_number = excluded.meter_serial_number, transition_group_id = excluded.transition_group_id, note = excluded.note, server_revision = excluded.server_revision, server_sequence = excluded.server_sequence, deleted_at = excluded.deleted_at WHERE metric_periods.owner_user_id = excluded.owner_user_id',
      change.entityId,
      String(data.metricId),
      String(data.title),
      String(data.reason),
      String(data.status),
      String(data.startedAt),
      data.endedAt ? String(data.endedAt) : null,
      data.locationLabel ? String(data.locationLabel) : null,
      data.meterSerialNumber ? String(data.meterSerialNumber) : null,
      data.transitionGroupId ? String(data.transitionGroupId) : null,
      data.note ? String(data.note) : null,
      userId,
      change.revision,
      change.changeSequence,
      null,
    );
    return;
  }

  await db.runAsync(
    'INSERT INTO metric_entries (id, metric_id, period_id, value_scaled, occurred_at, note, category_id, direction, kind, created_at, updated_at, owner_user_id, server_revision, server_sequence, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET metric_id = excluded.metric_id, period_id = excluded.period_id, value_scaled = excluded.value_scaled, occurred_at = excluded.occurred_at, note = excluded.note, category_id = excluded.category_id, direction = excluded.direction, kind = excluded.kind, created_at = excluded.created_at, updated_at = excluded.updated_at, server_revision = excluded.server_revision, server_sequence = excluded.server_sequence, deleted_at = excluded.deleted_at WHERE metric_entries.owner_user_id = excluded.owner_user_id',
    change.entityId,
    String(data.metricId),
    String(data.periodId),
    Number(data.valueScaled),
    String(data.occurredAt),
    data.note ? String(data.note) : null,
    data.categoryId ? String(data.categoryId) : null,
    data.direction === 'expense' || data.direction === 'income' ? data.direction : null,
    String(data.kind),
    String(data.createdAt),
    String(data.updatedAt),
    userId,
    change.revision,
    change.changeSequence,
    null,
  );
}

async function applyPulledChanges(
  db: SQLiteDatabase,
  userId: string,
  changes: SyncChange[],
  nextCursor: number,
) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE metric_sync_control SET suppress_outbox = 1 WHERE id = 1');
    for (const change of changes) {
      const unresolved = await db.getFirstAsync<OutboxRow>(
        "SELECT * FROM metric_sync_outbox WHERE owner_user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected') ORDER BY id LIMIT 1",
        userId,
        change.entityType,
        change.entityId,
      );

      if (unresolved) {
        if (change.revision <= unresolved.base_revision) {
          await updateServerMetadata(
            db,
            userId,
            change.entityType,
            change.entityId,
            change.revision,
            change.changeSequence,
          );
          continue;
        }

        const acceptedOperation =
          unresolved.status === 'pending' &&
          change.revision === unresolved.base_revision + 1 &&
          (unresolved.action === 'delete'
            ? Boolean(change.deletedAt)
            : payloadMatches(unresolved.payload_json, change));

        if (acceptedOperation) {
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'resolved', conflict_json = NULL, last_error = NULL WHERE id = ?",
            unresolved.id,
          );
          await updateServerMetadata(
            db,
            userId,
            change.entityType,
            change.entityId,
            change.revision,
            change.changeSequence,
          );
          const remaining = await db.getFirstAsync<{ id: number }>(
            "SELECT id FROM metric_sync_outbox WHERE owner_user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected') LIMIT 1",
            userId,
            change.entityType,
            change.entityId,
          );
          if (!remaining) await applyRemoteSnapshot(db, userId, change);
          continue;
        }

        await db.runAsync(
          "UPDATE metric_sync_outbox SET status = 'conflict', conflict_json = ?, last_error = ? WHERE id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected')",
          JSON.stringify(change),
          'На сервере появилась другая версия этой записи.',
          unresolved.id,
        );
        await updateServerMetadata(
          db,
          userId,
          change.entityType,
          change.entityId,
          change.revision,
          change.changeSequence,
        );
        continue;
      }

      await applyRemoteSnapshot(db, userId, change);
    }

    await db.runAsync(
      'INSERT INTO metric_sync_state (owner_user_id, pull_cursor, last_synced_at, last_error) VALUES (?, ?, ?, NULL) ON CONFLICT(owner_user_id) DO UPDATE SET pull_cursor = excluded.pull_cursor, last_synced_at = excluded.last_synced_at, last_error = NULL',
      userId,
      nextCursor,
      new Date().toISOString(),
    );
    await db.runAsync('UPDATE metric_sync_control SET suppress_outbox = 0 WHERE id = 1');
  });
}

async function pullAllChanges(
  db: SQLiteDatabase,
  userId: string,
  auth: AuthAccess,
) {
  for (let page = 0; page < 100; page += 1) {
    const state = await db.getFirstAsync<{ pull_cursor: number }>(
      'SELECT pull_cursor FROM metric_sync_state WHERE owner_user_id = ?',
      userId,
    );
    const cursor = state?.pull_cursor ?? 0;
    const response = await authenticatedRequest<PullResponse>(
      '/metrics/sync/pull?cursor=' + cursor + '&limit=250',
      auth,
    );
    if (!Array.isArray(response.changes) || !Number.isSafeInteger(response.nextCursor)) {
      throw new ApiError(502, 'Сервер вернул некорректный ответ синхронизации.');
    }
    await applyPulledChanges(db, userId, response.changes, response.nextCursor);
    if (!response.hasMore) return;
    if (response.nextCursor <= cursor) {
      throw new Error('Сервер не продвинул курсор синхронизации.');
    }
  }
  throw new Error('Слишком много изменений за один проход синхронизации.');
}

async function pushPendingOperations(
  db: SQLiteDatabase,
  userId: string,
  auth: AuthAccess,
) {
  for (let batch = 0; batch < 20; batch += 1) {
    const operations = await db.getAllAsync<OutboxRow>(
      "SELECT o.* FROM metric_sync_outbox o WHERE o.owner_user_id = ? AND o.status = 'pending' AND NOT EXISTS (SELECT 1 FROM metric_sync_outbox blocked WHERE blocked.owner_user_id = o.owner_user_id AND blocked.entity_type = o.entity_type AND blocked.entity_id = o.entity_id AND blocked.status IN ('conflict', 'rejected')) ORDER BY o.id LIMIT 100",
      userId,
    );
    if (operations.length === 0) return;

    await db.withTransactionAsync(async () => {
      for (const operation of operations) {
        await db.runAsync(
          "UPDATE metric_sync_outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ? AND status = 'pending'",
          operation.id,
        );
      }
    });

    let wireOperations: Array<Record<string, unknown>>;
    let response: PushResponse;
    try {
      wireOperations = operations.map((operation) => {
        let payload: Record<string, unknown> | undefined;
        if (operation.action === 'upsert') {
          if (!operation.payload_json) {
            throw new Error('В очереди синхронизации отсутствует снимок локальной записи.');
          }
          try {
            const parsed = JSON.parse(operation.payload_json) as unknown;
            if (!isRecord(parsed)) throw new Error('Invalid snapshot');
            payload = parsed;
          } catch {
            throw new Error('Не удалось прочитать локальный снимок для синхронизации.');
          }
        }
        return {
          operationId: operation.operation_id,
          entityType: operation.entity_type,
          entityId: operation.entity_id,
          action: operation.action,
          baseRevision: operation.base_revision,
          ...(payload ? { payload } : {}),
        };
      });
      response = await authenticatedRequest<PushResponse>(
        '/metrics/sync/push',
        auth,
        { method: 'POST', body: { operations: wireOperations } },
      );
    } catch (error) {
      await db.withTransactionAsync(async () => {
        for (const operation of operations) {
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'pending', last_error = ? WHERE id = ? AND status = 'sending'",
            error instanceof Error ? error.message : 'Ошибка сети',
            operation.id,
          );
        }
      });
      throw error;
    }

    const resultsById = new Map(
      (Array.isArray(response.results) ? response.results : []).map((result) => [
        result.operationId,
        result,
      ]),
    );

    await db.withTransactionAsync(async () => {
      for (const operation of operations) {
        const result = resultsById.get(operation.operation_id);
        if (!result) {
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'pending', last_error = ? WHERE id = ? AND status = 'sending'",
            'Сервер не подтвердил операцию.',
            operation.id,
          );
          continue;
        }

        if (result.status === 'accepted' || result.status === 'duplicate') {
          if (typeof result.revision === 'number' && typeof result.changeSequence === 'number') {
            await updateServerMetadata(
              db,
              userId,
              operation.entity_type,
              operation.entity_id,
              result.revision,
              result.changeSequence,
            );
          }
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'resolved', conflict_json = NULL, last_error = NULL WHERE id = ?",
            operation.id,
          );
        } else if (result.status === 'conflict') {
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'conflict', conflict_json = ?, last_error = ? WHERE id = ?",
            JSON.stringify({ current: result.current ?? null }),
            'Запись была изменена на другом устройстве.',
            operation.id,
          );
          const current = isRecord(result.current) ? result.current : null;
          if (current && typeof current.revision === 'number' && typeof current.changeSequence === 'number') {
            await updateServerMetadata(
              db,
              userId,
              operation.entity_type,
              operation.entity_id,
              current.revision,
              current.changeSequence,
            );
          }
        } else {
          await db.runAsync(
            "UPDATE metric_sync_outbox SET status = 'rejected', last_error = ?, conflict_json = ? WHERE id = ?",
            result.message ?? 'Сервер отклонил изменение.',
            JSON.stringify({ current: result.current ?? null }),
            operation.id,
          );
        }
      }
    });
  }
  throw new Error('Очередь синхронизации слишком большая для одного прохода.');
}

export async function runMetricsSync(
  db: SQLiteDatabase,
  userId: string,
  auth: AuthAccess,
) {
  await assignLegacyRows(db, userId);
  await pullAllChanges(db, userId, auth);
  await pushPendingOperations(db, userId, auth);
  await pullAllChanges(db, userId, auth);
  await db.runAsync(
    'UPDATE metric_sync_state SET last_synced_at = ?, last_error = NULL WHERE owner_user_id = ?',
    new Date().toISOString(),
    userId,
  );
}

export async function getMetricsSyncSummary(
  db: SQLiteDatabase,
  userId: string,
): Promise<MetricsSyncSummary> {
  const counts = await db.getFirstAsync<{
    pending: number;
    conflicts: number;
    rejected: number;
  }>(
    "SELECT SUM(CASE WHEN status IN ('pending', 'sending') THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status = 'conflict' THEN 1 ELSE 0 END) AS conflicts, SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected FROM metric_sync_outbox WHERE owner_user_id = ?",
    userId,
  );
  const state = await db.getFirstAsync<{
    last_synced_at: string | null;
    last_error: string | null;
  }>(
    'SELECT last_synced_at, last_error FROM metric_sync_state WHERE owner_user_id = ?',
    userId,
  );
  return {
    pending: counts?.pending ?? 0,
    conflicts: counts?.conflicts ?? 0,
    rejected: counts?.rejected ?? 0,
    lastSyncedAt: state?.last_synced_at ?? null,
    lastError: state?.last_error ?? null,
  };
}

export async function getMetricsSyncConflicts(
  db: SQLiteDatabase,
  userId: string,
) {
  return db.getAllAsync<OutboxRow>(
    "SELECT * FROM metric_sync_outbox WHERE owner_user_id = ? AND status IN ('conflict', 'rejected') ORDER BY id",
    userId,
  );
}

async function readLocalPayload(
  db: SQLiteDatabase,
  userId: string,
  type: EntityType,
  id: string,
): Promise<Record<string, unknown> | null> {
  if (type === 'metric') {
    const row = await db.getFirstAsync<Record<string, unknown>>(
      'SELECT id, name, mode, category_id, unit, precision, icon, color, aggregation, created_at, archived_at FROM metrics WHERE id = ? AND owner_user_id = ?',
      id,
      userId,
    );
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      mode: row.mode,
      categoryId: row.category_id,
      unit: row.unit,
      precision: row.precision,
      icon: row.icon,
      color: row.color,
      aggregation: row.aggregation,
      createdAt: row.created_at,
      archivedAt: row.archived_at,
    };
  }
  if (type === 'period') {
    const row = await db.getFirstAsync<Record<string, unknown>>(
      'SELECT id, metric_id, title, reason, status, started_at, ended_at, location_label, meter_serial_number, transition_group_id, note FROM metric_periods WHERE id = ? AND owner_user_id = ?',
      id,
      userId,
    );
    if (!row) return null;
    return {
      id: row.id,
      metricId: row.metric_id,
      title: row.title,
      reason: row.reason,
      status: row.status,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      locationLabel: row.location_label,
      meterSerialNumber: row.meter_serial_number,
      transitionGroupId: row.transition_group_id,
      note: row.note,
    };
  }
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT id, metric_id, period_id, value_scaled, occurred_at, note, category_id, direction, kind, created_at FROM metric_entries WHERE id = ? AND owner_user_id = ?',
    id,
    userId,
  );
  if (!row) return null;
  return {
    id: row.id,
    metricId: row.metric_id,
    periodId: row.period_id,
    valueScaled: row.value_scaled,
    occurredAt: row.occurred_at,
    note: row.note,
    categoryId: row.category_id,
    direction: row.direction,
    kind: row.kind,
    createdAt: row.created_at,
  };
}

export async function resolveMetricsSyncConflict(
  db: SQLiteDatabase,
  userId: string,
  outboxId: number,
  choice: 'keep_local' | 'use_server',
) {
  const conflict = await db.getFirstAsync<OutboxRow>(
    "SELECT * FROM metric_sync_outbox WHERE id = ? AND owner_user_id = ? AND status IN ('conflict', 'rejected')",
    outboxId,
    userId,
  );
  if (!conflict) throw new Error('Конфликт уже разрешён или не найден.');

  let conflictPayload: unknown = null;
  try {
    conflictPayload = conflict.conflict_json ? JSON.parse(conflict.conflict_json) : null;
  } catch {
    conflictPayload = null;
  }
  const conflictObject = isRecord(conflictPayload) ? conflictPayload : {};
  const currentObject = isRecord(conflictObject.current)
    ? conflictObject.current
    : isRecord(conflictObject.data)
      ? conflictObject.data
      : null;
  const currentDeleted = Boolean(conflictObject.deletedAt ?? currentObject?.deletedAt);
  const remoteRevision = typeof currentObject?.revision === 'number'
    ? currentObject.revision
    : typeof conflictObject.revision === 'number'
      ? conflictObject.revision
      : 0;
  const remoteSequence = typeof currentObject?.changeSequence === 'number'
    ? currentObject.changeSequence
    : typeof conflictObject.changeSequence === 'number'
      ? conflictObject.changeSequence
      : 0;

  if (choice === 'keep_local' && currentDeleted) {
    throw new Error('Серверная запись уже удалена. Её нельзя восстановить под прежним ID; создай новый показатель.');
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE metric_sync_control SET suppress_outbox = 1 WHERE id = 1');

    if (choice === 'use_server') {
      await db.runAsync(
        "UPDATE metric_sync_outbox SET status = 'resolved', last_error = NULL WHERE owner_user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected')",
        userId,
        conflict.entity_type,
        conflict.entity_id,
      );
      if (!currentObject || currentDeleted) {
        await db.runAsync(
          'DELETE FROM ' + tableFor(conflict.entity_type) + ' WHERE id = ? AND owner_user_id = ?',
          conflict.entity_id,
          userId,
        );
      } else {
        const change: SyncChange = {
          entityType: conflict.entity_type,
          entityId: conflict.entity_id,
          revision: remoteRevision,
          changeSequence: remoteSequence,
          deletedAt: null,
          data: currentObject,
        };
        await applyRemoteSnapshot(db, userId, change);
      }
    } else {
      const localPayload = await readLocalPayload(
        db,
        userId,
        conflict.entity_type,
        conflict.entity_id,
      );
      const action: OperationAction = localPayload ? 'upsert' : 'delete';
      const operationId = createOperationId();
      await db.runAsync(
        "UPDATE metric_sync_outbox SET status = 'resolved' WHERE owner_user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'sending', 'conflict', 'rejected')",
        userId,
        conflict.entity_type,
        conflict.entity_id,
      );
      await db.runAsync(
        "INSERT INTO metric_sync_outbox (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)",
        operationId,
        userId,
        conflict.entity_type,
        conflict.entity_id,
        action,
        remoteRevision,
        localPayload ? JSON.stringify(localPayload) : null,
        new Date().toISOString(),
      );
      await updateServerMetadata(
        db,
        userId,
        conflict.entity_type,
        conflict.entity_id,
        remoteRevision,
        remoteSequence,
      );
    }

    await db.runAsync(
      "UPDATE metric_sync_outbox SET status = 'resolved', last_error = NULL WHERE owner_user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('conflict', 'rejected')",
      userId,
      conflict.entity_type,
      conflict.entity_id,
    );
    await db.runAsync('UPDATE metric_sync_control SET suppress_outbox = 0 WHERE id = 1');
  });
}

function createOperationId() {
  const randomPart = Math.random().toString(36).slice(2);
  return Date.now().toString(36) + '-' + randomPart + '-' + Math.random().toString(36).slice(2);
}
