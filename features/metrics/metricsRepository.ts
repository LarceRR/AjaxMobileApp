import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  CreateEntryInput,
  CreateMetricInput,
  Metric,
  MetricDetails,
  MetricEntry,
  MetricEventSummary,
  MetricPeriod,
  MetricReason,
  MetricSummary,
  StartGroupPeriodInput,
  StartNewPeriodInput,
} from './types';

const DATABASE_VERSION = 3;

type MetricRow = {
  id: string;
  name: string;
  mode: Metric['mode'];
  category_id: string;
  unit: string;
  precision: number;
  icon: string;
  color: string;
  aggregation: Metric['aggregation'];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  active_period_id: string | null;
  active_period_title: string | null;
  active_period_started_at: string | null;
  active_location_label: string | null;
  active_meter_serial_number: string | null;
  latest_value_scaled: number | null;
  latest_entry_at: string | null;
  period_count: number;
  entry_count: number;
};

type PeriodRow = {
  id: string;
  metric_id: string;
  title: string;
  reason: MetricReason;
  status: 'active' | 'closed';
  started_at: string;
  ended_at: string | null;
  location_label: string | null;
  meter_serial_number: string | null;
  transition_group_id: string | null;
  note: string | null;
};

type EntryRow = {
  id: string;
  metric_id: string;
  period_id: string;
  value_scaled: number;
  occurred_at: string;
  note: string | null;
  category_id: string | null;
  direction: 'expense' | 'income' | null;
  kind: 'opening' | 'regular' | 'closing';
  created_at: string;
  updated_at: string;
};

function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toScaledValue(value: string | undefined, precision: number): number | null {
  if (value === undefined || value.trim() === '') return null;
  const normalized = value.trim().replace(/\s/g, '').replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    throw new Error('Введите корректное числовое значение.');
  }
  const scaled = Math.round(parsed * 10 ** precision);
  if (!Number.isSafeInteger(scaled)) {
    throw new Error('Значение слишком большое.');
  }
  return scaled;
}

function mapMetric(row: MetricRow): MetricSummary {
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
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
    activePeriodId: row.active_period_id,
    activePeriodTitle: row.active_period_title,
    activePeriodStartedAt: row.active_period_started_at,
    activeLocationLabel: row.active_location_label,
    activeMeterSerialNumber: row.active_meter_serial_number,
    latestValueScaled: row.latest_value_scaled,
    latestEntryAt: row.latest_entry_at,
    periodCount: row.period_count ?? 0,
    entryCount: row.entry_count ?? 0,
  };
}

function mapPeriod(row: PeriodRow): MetricPeriod {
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

function mapEntry(row: EntryRow): MetricEntry {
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
    updatedAt: row.updated_at,
  };
}

const SUMMARY_SELECT = `
SELECT
  m.id,
  m.name,
  m.mode,
  m.category_id,
  m.unit,
  m.precision,
  m.icon,
  m.color,
  m.aggregation,
  m.created_at,
  m.updated_at,
  m.archived_at,
  p.id AS active_period_id,
  p.title AS active_period_title,
  p.started_at AS active_period_started_at,
  p.location_label AS active_location_label,
  p.meter_serial_number AS active_meter_serial_number,
  (
    SELECT e.value_scaled
    FROM metric_entries e
    WHERE e.metric_id = m.id AND e.period_id = p.id AND e.owner_user_id = m.owner_user_id
    ORDER BY e.occurred_at DESC, e.created_at DESC
    LIMIT 1
  ) AS latest_value_scaled,
  (
    SELECT e.occurred_at
    FROM metric_entries e
    WHERE e.metric_id = m.id AND e.period_id = p.id AND e.owner_user_id = m.owner_user_id
    ORDER BY e.occurred_at DESC, e.created_at DESC
    LIMIT 1
  ) AS latest_entry_at,
  (SELECT COUNT(*) FROM metric_periods mp WHERE mp.metric_id = m.id AND mp.owner_user_id = m.owner_user_id) AS period_count,
  (SELECT COUNT(*) FROM metric_entries me WHERE me.metric_id = m.id AND me.owner_user_id = m.owner_user_id) AS entry_count
FROM metrics m
LEFT JOIN metric_periods p
  ON p.metric_id = m.id AND p.owner_user_id = m.owner_user_id AND p.status = 'active'
`;

export async function migrateMetricsDb(db: SQLiteDatabase) {
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = result?.user_version ?? 0;
  if (currentVersion >= DATABASE_VERSION) return;

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS metrics (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('counter', 'event', 'measurement')),
      category_id TEXT NOT NULL,
      unit TEXT NOT NULL,
      precision INTEGER NOT NULL DEFAULT 2 CHECK (precision BETWEEN 0 AND 6),
      icon TEXT NOT NULL DEFAULT 'gauge',
      color TEXT NOT NULL,
      aggregation TEXT NOT NULL DEFAULT 'latest'
        CHECK (aggregation IN ('sum', 'latest', 'average', 'min', 'max')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      archived_at TEXT
    );

    CREATE TABLE IF NOT EXISTS metric_periods (
      id TEXT PRIMARY KEY NOT NULL,
      metric_id TEXT NOT NULL REFERENCES metrics(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      reason TEXT NOT NULL
        CHECK (reason IN ('initial', 'relocation', 'meter_replacement', 'reset', 'other')),
      status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
      started_at TEXT NOT NULL,
      ended_at TEXT,
      location_label TEXT,
      meter_serial_number TEXT,
      transition_group_id TEXT,
      note TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_metric_period_one_active
      ON metric_periods(metric_id) WHERE status = 'active';
    CREATE INDEX IF NOT EXISTS idx_metric_period_history
      ON metric_periods(metric_id, started_at DESC);

    CREATE TABLE IF NOT EXISTS metric_entries (
      id TEXT PRIMARY KEY NOT NULL,
      metric_id TEXT NOT NULL REFERENCES metrics(id) ON DELETE CASCADE,
      period_id TEXT NOT NULL REFERENCES metric_periods(id) ON DELETE CASCADE,
      value_scaled INTEGER NOT NULL,
      occurred_at TEXT NOT NULL,
      note TEXT,
      category_id TEXT,
      direction TEXT CHECK (direction IN ('expense', 'income') OR direction IS NULL),
      kind TEXT NOT NULL DEFAULT 'regular'
        CHECK (kind IN ('opening', 'regular', 'closing')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_metric_entries_history
      ON metric_entries(metric_id, period_id, occurred_at DESC);
  `);

  if (currentVersion < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
      ALTER TABLE metrics ADD COLUMN owner_user_id TEXT;
      ALTER TABLE metrics ADD COLUMN server_revision INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metrics ADD COLUMN server_sequence INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metrics ADD COLUMN deleted_at TEXT;

      ALTER TABLE metric_periods ADD COLUMN owner_user_id TEXT;
      ALTER TABLE metric_periods ADD COLUMN server_revision INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metric_periods ADD COLUMN server_sequence INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metric_periods ADD COLUMN deleted_at TEXT;

      ALTER TABLE metric_entries ADD COLUMN owner_user_id TEXT;
      ALTER TABLE metric_entries ADD COLUMN server_revision INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metric_entries ADD COLUMN server_sequence INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE metric_entries ADD COLUMN deleted_at TEXT;

      CREATE INDEX IF NOT EXISTS idx_metrics_owner_updated
        ON metrics(owner_user_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_metric_periods_owner_metric
        ON metric_periods(owner_user_id, metric_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_metric_entries_owner_history
        ON metric_entries(owner_user_id, metric_id, period_id, occurred_at DESC);

      CREATE TABLE IF NOT EXISTS metric_sync_outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operation_id TEXT NOT NULL UNIQUE,
        owner_user_id TEXT NOT NULL,
        entity_type TEXT NOT NULL CHECK (entity_type IN ('metric', 'period', 'entry')),
        entity_id TEXT NOT NULL,
        action TEXT NOT NULL CHECK (action IN ('upsert', 'delete')),
        base_revision INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'sending', 'conflict', 'rejected', 'resolved')),
        conflict_json TEXT,
        last_error TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_metrics_outbox_pending_entity
        ON metric_sync_outbox(owner_user_id, entity_type, entity_id)
        WHERE status = 'pending' AND attempts = 0;
      CREATE INDEX IF NOT EXISTS idx_metrics_outbox_queue
        ON metric_sync_outbox(owner_user_id, status, id);

      CREATE TABLE IF NOT EXISTS metric_sync_state (
        owner_user_id TEXT PRIMARY KEY NOT NULL,
        pull_cursor INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT,
        last_error TEXT
      );

      CREATE TABLE IF NOT EXISTS metric_sync_control (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        suppress_outbox INTEGER NOT NULL DEFAULT 0
      );
      INSERT OR IGNORE INTO metric_sync_control (id, suppress_outbox) VALUES (1, 0);

      CREATE TRIGGER IF NOT EXISTS trg_metrics_sync_insert
      AFTER INSERT ON metrics
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'metric', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'metric'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'name', NEW.name, 'mode', NEW.mode, 'categoryId', NEW.category_id,
            'unit', NEW.unit, 'precision', NEW.precision, 'icon', NEW.icon, 'color', NEW.color,
            'aggregation', NEW.aggregation, 'createdAt', NEW.created_at, 'archivedAt', NEW.archived_at
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metrics_sync_update
      AFTER UPDATE OF owner_user_id, name, mode, category_id, unit, precision, icon, color, aggregation, archived_at
      ON metrics
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'metric', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'metric'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'name', NEW.name, 'mode', NEW.mode, 'categoryId', NEW.category_id,
            'unit', NEW.unit, 'precision', NEW.precision, 'icon', NEW.icon, 'color', NEW.color,
            'aggregation', NEW.aggregation, 'createdAt', NEW.created_at, 'archivedAt', NEW.archived_at
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metrics_cancel_unsent_children
      BEFORE DELETE ON metrics
      WHEN OLD.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        UPDATE metric_sync_outbox
        SET status = 'resolved', last_error = NULL
        WHERE owner_user_id = OLD.owner_user_id
          AND status = 'pending'
          AND attempts = 0
          AND (
            (entity_type = 'period' AND entity_id IN (SELECT id FROM metric_periods WHERE metric_id = OLD.id))
            OR
            (entity_type = 'entry' AND entity_id IN (SELECT id FROM metric_entries WHERE metric_id = OLD.id))
          );
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metrics_sync_delete
      AFTER DELETE ON metrics
      WHEN OLD.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), OLD.owner_user_id, 'metric', OLD.id, 'delete',
          OLD.server_revision, 'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'delete', payload_json = NULL, created_at = excluded.created_at,
          conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_periods_sync_insert
      AFTER INSERT ON metric_periods
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'period', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'period'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'metricId', NEW.metric_id, 'title', NEW.title, 'reason', NEW.reason,
            'status', NEW.status, 'startedAt', NEW.started_at, 'endedAt', NEW.ended_at,
            'locationLabel', NEW.location_label, 'meterSerialNumber', NEW.meter_serial_number,
            'transitionGroupId', NEW.transition_group_id, 'note', NEW.note
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_periods_sync_update
      AFTER UPDATE OF owner_user_id, metric_id, title, reason, status, started_at, ended_at,
        location_label, meter_serial_number, transition_group_id, note
      ON metric_periods
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'period', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'period'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'metricId', NEW.metric_id, 'title', NEW.title, 'reason', NEW.reason,
            'status', NEW.status, 'startedAt', NEW.started_at, 'endedAt', NEW.ended_at,
            'locationLabel', NEW.location_label, 'meterSerialNumber', NEW.meter_serial_number,
            'transitionGroupId', NEW.transition_group_id, 'note', NEW.note
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_periods_cancel_unsent_entries
      BEFORE DELETE ON metric_periods
      WHEN OLD.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        UPDATE metric_sync_outbox
        SET status = 'resolved', last_error = NULL
        WHERE owner_user_id = OLD.owner_user_id
          AND entity_type = 'entry'
          AND status = 'pending'
          AND attempts = 0
          AND entity_id IN (SELECT id FROM metric_entries WHERE period_id = OLD.id);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_periods_sync_delete
      AFTER DELETE ON metric_periods
      WHEN OLD.owner_user_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM metrics WHERE id = OLD.metric_id)
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), OLD.owner_user_id, 'period', OLD.id, 'delete',
          OLD.server_revision, 'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
        WHERE EXISTS (SELECT 1 FROM metrics WHERE id = OLD.metric_id)
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'delete', payload_json = NULL, created_at = excluded.created_at,
          conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_entries_sync_insert
      AFTER INSERT ON metric_entries
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'entry', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'entry'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'metricId', NEW.metric_id, 'periodId', NEW.period_id,
            'valueScaled', NEW.value_scaled, 'occurredAt', NEW.occurred_at, 'note', NEW.note,
            'categoryId', NEW.category_id, 'direction', NEW.direction, 'kind', NEW.kind,
            'createdAt', NEW.created_at
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_entries_sync_update
      AFTER UPDATE OF owner_user_id, metric_id, period_id, value_scaled, occurred_at,
        note, category_id, direction, kind
      ON metric_entries
      WHEN NEW.owner_user_id IS NOT NULL
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), NEW.owner_user_id, 'entry', NEW.id, 'upsert',
          NEW.server_revision + (SELECT COUNT(*) FROM metric_sync_outbox
            WHERE owner_user_id = NEW.owner_user_id AND entity_type = 'entry'
              AND entity_id = NEW.id AND status IN ('sending', 'pending') AND attempts > 0),
          'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), json_object(
            'id', NEW.id, 'metricId', NEW.metric_id, 'periodId', NEW.period_id,
            'valueScaled', NEW.value_scaled, 'occurredAt', NEW.occurred_at, 'note', NEW.note,
            'categoryId', NEW.category_id, 'direction', NEW.direction, 'kind', NEW.kind,
            'createdAt', NEW.created_at
          )
        WHERE 1
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'upsert', created_at = excluded.created_at,
          payload_json = excluded.payload_json, conflict_json = NULL, last_error = NULL;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_metric_entries_sync_delete
      AFTER DELETE ON metric_entries
      WHEN OLD.owner_user_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM metric_periods WHERE id = OLD.period_id)
        AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
      BEGIN
        INSERT INTO metric_sync_outbox
          (operation_id, owner_user_id, entity_type, entity_id, action, base_revision, status, created_at, payload_json)
        SELECT lower(hex(randomblob(16))), OLD.owner_user_id, 'entry', OLD.id, 'delete',
          OLD.server_revision, 'pending', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
        WHERE EXISTS (SELECT 1 FROM metric_periods WHERE id = OLD.period_id)
        ON CONFLICT(owner_user_id, entity_type, entity_id) WHERE status = 'pending' AND attempts = 0
        DO UPDATE SET action = 'delete', payload_json = NULL, created_at = excluded.created_at,
          conflict_json = NULL, last_error = NULL;
      END;
    `);
      await db.execAsync('PRAGMA user_version = 2;');
    });
  }
  if (currentVersion < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        DROP INDEX IF EXISTS idx_metrics_outbox_pending_entity;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_metrics_outbox_pending_entity
          ON metric_sync_outbox(owner_user_id, entity_type, entity_id)
          WHERE status = 'pending' AND attempts = 0;

        CREATE TRIGGER IF NOT EXISTS trg_metrics_cancel_unsent_children
        BEFORE DELETE ON metrics
        WHEN OLD.owner_user_id IS NOT NULL
          AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
        BEGIN
          UPDATE metric_sync_outbox
          SET status = 'resolved', last_error = NULL
          WHERE owner_user_id = OLD.owner_user_id
            AND status = 'pending'
            AND attempts = 0
            AND (
              (entity_type = 'period' AND entity_id IN (SELECT id FROM metric_periods WHERE metric_id = OLD.id))
              OR
              (entity_type = 'entry' AND entity_id IN (SELECT id FROM metric_entries WHERE metric_id = OLD.id))
            );
        END;

        CREATE TRIGGER IF NOT EXISTS trg_metric_periods_cancel_unsent_entries
        BEFORE DELETE ON metric_periods
        WHEN OLD.owner_user_id IS NOT NULL
          AND COALESCE((SELECT suppress_outbox FROM metric_sync_control WHERE id = 1), 0) = 0
        BEGIN
          UPDATE metric_sync_outbox
          SET status = 'resolved', last_error = NULL
          WHERE owner_user_id = OLD.owner_user_id
            AND entity_type = 'entry'
            AND status = 'pending'
            AND attempts = 0
            AND entity_id IN (SELECT id FROM metric_entries WHERE period_id = OLD.id);
        END;
      `);
      await db.execAsync('PRAGMA user_version = 3;');
    });
  }
}

export async function getMetricSummaries(
  db: SQLiteDatabase,
  userId: string,
  options?: { search?: string; mode?: string; limit?: number; includeArchived?: boolean },
): Promise<MetricSummary[]> {
  const clauses: string[] = ['m.owner_user_id = ?'];
  const params: (string | number)[] = [userId];

  if (!options?.includeArchived) clauses.push('m.archived_at IS NULL');
  if (options?.mode && options.mode !== 'all') {
    clauses.push('m.mode = ?');
    params.push(options.mode);
  }
  if (options?.search?.trim()) {
    clauses.push('(m.name LIKE ? OR m.category_id LIKE ? OR m.unit LIKE ? OR p.location_label LIKE ?)');
    const term = `%${options.search.trim()}%`;
    params.push(term, term, term, term);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.max(1, Math.min(options?.limit ?? 200, 500));
  const rows = await db.getAllAsync<MetricRow>(
    `${SUMMARY_SELECT} ${where} ORDER BY m.updated_at DESC LIMIT ${limit}`,
    ...params,
  );
  return rows.map(mapMetric);
}

export async function getMetricDetails(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
): Promise<MetricDetails | null> {
  const row = await db.getFirstAsync<MetricRow>(
    `${SUMMARY_SELECT} WHERE m.id = ? AND m.owner_user_id = ? LIMIT 1`,
    metricId,
    userId,
  );
  if (!row) return null;

  const periods = await db.getAllAsync<PeriodRow>(
    'SELECT * FROM metric_periods WHERE metric_id = ? AND owner_user_id = ? ORDER BY started_at DESC',
    metricId,
    userId,
  );
  const entries = row.mode === 'counter'
    ? await db.getAllAsync<EntryRow>(
        `SELECT * FROM metric_entries
         WHERE metric_id = ? AND owner_user_id = ?
         ORDER BY occurred_at DESC, created_at DESC`,
        metricId,
        userId,
      )
    : await db.getAllAsync<EntryRow>(
        `SELECT * FROM metric_entries
         WHERE metric_id = ? AND owner_user_id = ? AND (
           kind IN ('opening', 'closing')
           OR id IN (
             SELECT id FROM metric_entries
             WHERE metric_id = ? AND owner_user_id = ? AND kind = 'regular'
             ORDER BY occurred_at DESC, created_at DESC
             LIMIT 200
           )
         )
         ORDER BY occurred_at DESC, created_at DESC`,
        metricId,
        userId,
        metricId,
        userId,
      );

  let eventStats: MetricEventSummary | null = null;
  if (row.mode === 'event' && row.active_period_id) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
    const totals = await db.getFirstAsync<{
      expenses: number | null;
      income: number | null;
      count: number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN direction = 'income' THEN 0 ELSE value_scaled END), 0) AS expenses,
         COALESCE(SUM(CASE WHEN direction = 'income' THEN value_scaled ELSE 0 END), 0) AS income,
         COUNT(*) AS count
       FROM metric_entries
       WHERE metric_id = ? AND owner_user_id = ? AND period_id = ? AND occurred_at >= ? AND occurred_at < ?`,
      metricId,
      userId,
      row.active_period_id,
      monthStart,
      nextMonthStart,
    );
    const categories = await db.getAllAsync<{ name: string; value: number }>(
      `SELECT COALESCE(category_id, 'Без категории') AS name, SUM(value_scaled) AS value
       FROM metric_entries
       WHERE metric_id = ? AND owner_user_id = ? AND period_id = ? AND occurred_at >= ? AND occurred_at < ?
         AND (direction IS NULL OR direction != 'income')
       GROUP BY COALESCE(category_id, 'Без категории')
       ORDER BY value DESC
       LIMIT 4`,
      metricId,
      userId,
      row.active_period_id,
      monthStart,
      nextMonthStart,
    );
    const expenses = totals?.expenses ?? 0;
    const income = totals?.income ?? 0;
    eventStats = {
      expenses,
      income,
      balance: income - expenses,
      count: totals?.count ?? 0,
      categories,
    };
  }

  return {
    metric: mapMetric(row),
    periods: periods.map(mapPeriod),
    entries: entries.map(mapEntry),
    eventStats,
  };
}

export async function createMetric(
  db: SQLiteDatabase,
  userId: string,
  input: CreateMetricInput,
): Promise<string> {
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name) throw new Error('Укажите название показателя.');
  if (!unit) throw new Error('Укажите единицу измерения.');

  const id = createId();
  const periodId = createId();
  const now = input.startAt ?? new Date().toISOString();
  const precision = Math.max(0, Math.min(6, input.precision));
  const openingValue = toScaledValue(input.initialValue, precision);
  if (openingValue !== null && input.mode !== 'measurement' && openingValue < 0) {
    throw new Error('Для счётчика и денежной операции значение не может быть отрицательным.');
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO metrics
       (id, name, mode, category_id, unit, precision, icon, color, aggregation, created_at, updated_at, owner_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      input.mode,
      input.categoryId,
      unit,
      precision,
      input.icon,
      input.color,
      input.mode === 'event' ? 'sum' : input.mode === 'counter' ? 'latest' : 'average',
      now,
      now,
      userId,
    );

    await db.runAsync(
      `INSERT INTO metric_periods
       (id, metric_id, title, reason, status, started_at, location_label, meter_serial_number, owner_user_id)
       VALUES (?, ?, ?, 'initial', 'active', ?, ?, ?, ?)`,
      periodId,
      id,
      'Период 1',
      now,
      input.locationLabel?.trim() || null,
      input.meterSerialNumber?.trim() || null,
      userId,
    );

    if (openingValue !== null) {
      await insertEntry(db, {
        id: createId(),
        ownerUserId: userId,
        metricId: id,
        periodId,
        valueScaled: openingValue,
        occurredAt: now,
        kind: input.mode === 'event' ? 'regular' : 'opening',
        direction: input.mode === 'event' ? 'expense' : null,
        note: input.mode === 'event' ? 'Первая операция' : 'Начальное значение',
        categoryId: input.mode === 'event' ? input.categoryId : null,
      });
    }
  });

  return id;
}

async function insertEntry(
  db: SQLiteDatabase,
  entry: {
    id: string;
    ownerUserId: string;
    metricId: string;
    periodId: string;
    valueScaled: number;
    occurredAt: string;
    kind: 'opening' | 'regular' | 'closing';
    direction: 'expense' | 'income' | null;
    note?: string | null;
    categoryId?: string | null;
  },
) {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO metric_entries
     (id, metric_id, period_id, value_scaled, occurred_at, note, category_id, direction, kind, created_at, updated_at, owner_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id,
    entry.metricId,
    entry.periodId,
    entry.valueScaled,
    entry.occurredAt,
    entry.note ?? null,
    entry.categoryId ?? null,
    entry.direction,
    entry.kind,
    now,
    now,
    entry.ownerUserId,
  );
}

export async function createMetricEntry(
  db: SQLiteDatabase,
  userId: string,
  input: CreateEntryInput,
): Promise<void> {
  const metric = await db.getFirstAsync<{
    mode: Metric['mode'];
    precision: number;
    updated_at: string;
  }>('SELECT mode, precision, updated_at FROM metrics WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL', input.metricId, userId);
  if (!metric) throw new Error('Показатель не найден или находится в архиве.');

  const period = await db.getFirstAsync<{ id: string; started_at: string; entry_count: number }>(
    `SELECT id, started_at,
       (SELECT COUNT(*) FROM metric_entries e WHERE e.period_id = metric_periods.id AND e.owner_user_id = metric_periods.owner_user_id) AS entry_count
     FROM metric_periods
     WHERE metric_id = ? AND owner_user_id = ? AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`,
    input.metricId,
    userId,
  );
  if (!period) throw new Error('У показателя нет активного периода. Создайте новый период.');

  const valueScaled = toScaledValue(input.value, metric.precision);
  if (valueScaled === null) throw new Error('Введите значение.');
  if (metric.mode !== 'measurement' && valueScaled < 0) {
    throw new Error('Для счётчика и денежной операции значение не может быть отрицательным.');
  }
  const now = new Date().toISOString();
  const occurredAtDate = new Date(input.occurredAt ?? now);
  if (!Number.isFinite(occurredAtDate.getTime())) throw new Error('Укажите корректную дату записи.');

  const periodStart = new Date(period.started_at).getTime();
  if (Number.isFinite(periodStart) && occurredAtDate.getTime() < periodStart) {
    throw new Error('Дата записи не может быть раньше начала текущего периода.');
  }

  if (metric.mode === 'counter') {
    const instant = occurredAtDate.getTime();
    const rows = await db.getAllAsync<{ value_scaled: number; occurred_at: string; created_at: string }>(
      `SELECT value_scaled, occurred_at, created_at
       FROM metric_entries
       WHERE metric_id = ? AND period_id = ? AND owner_user_id = ?
       ORDER BY occurred_at ASC, created_at ASC`,
      input.metricId,
      period.id,
      userId,
    );
    const previousRows = rows.filter((row) => new Date(row.occurred_at).getTime() <= instant);
    const previous = previousRows[previousRows.length - 1];
    const next = rows.find((row) => new Date(row.occurred_at).getTime() > instant);
    if (previous && valueScaled < previous.value_scaled) {
      throw new Error('Новое показание меньше предыдущего. Проверь значение или начни новый период, если счётчик заменили или обнулили.');
    }
    if (next && valueScaled > next.value_scaled) {
      throw new Error('Новое показание больше следующего показания. Проверь дату и значение.');
    }
  }

  await db.withTransactionAsync(async () => {
    await insertEntry(db, {
      id: createId(),
      ownerUserId: userId,
      metricId: input.metricId,
      periodId: period.id,
      valueScaled,
      occurredAt: occurredAtDate.toISOString(),
      kind: metric.mode !== 'event' && period.entry_count === 0 ? 'opening' : 'regular',
      direction: metric.mode === 'event' ? input.direction ?? 'expense' : null,
      note: input.note?.trim() || (metric.mode !== 'event' && period.entry_count === 0 ? 'Начальное значение периода' : null),
      categoryId: input.categoryId?.trim() || null,
    });
    await db.runAsync(
      'UPDATE metrics SET updated_at = ? WHERE id = ? AND owner_user_id = ?',
      now,
      input.metricId,
      userId,
    );
  });
}

export async function startNewMetricPeriod(
  db: SQLiteDatabase,
  userId: string,
  input: StartNewPeriodInput,
): Promise<void> {
  const metric = await db.getFirstAsync<{
    id: string;
    precision: number;
    mode: Metric['mode'];
  }>(
    'SELECT id, precision, mode FROM metrics WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL',
    input.metricId,
    userId,
  );
  if (!metric) throw new Error('Показатель не найден.');

  const now = input.startedAt ?? new Date().toISOString();
  const openingValue = toScaledValue(input.openingValue, metric.precision);
  const closingValue = toScaledValue(input.closingValue, metric.precision);
  if (metric.mode !== 'measurement') {
    if (openingValue !== null && openingValue < 0) throw new Error('Начальное значение не может быть отрицательным.');
    if (closingValue !== null && closingValue < 0) throw new Error('Финальное значение не может быть отрицательным.');
  }
  const nextPeriodId = createId();

  await db.withTransactionAsync(async () => {
    const currentPeriod = await db.getFirstAsync<{ id: string; title: string }>(
      `SELECT id, title FROM metric_periods
       WHERE metric_id = ? AND owner_user_id = ? AND status = 'active'
       LIMIT 1`,
      input.metricId,
      userId,
    );
    if (!currentPeriod) throw new Error('Нет активного периода для завершения.');
    if (metric.mode === 'counter' && closingValue !== null) {
      const previous = await db.getFirstAsync<{ value_scaled: number }>(
        `SELECT value_scaled FROM metric_entries
         WHERE period_id = ? AND owner_user_id = ? AND kind != 'closing'
         ORDER BY occurred_at DESC, created_at DESC LIMIT 1`,
        currentPeriod.id,
        userId,
      );
      if (previous && closingValue < previous.value_scaled) {
        throw new Error('Финальное показание меньше предыдущего. Проверь значение или оставь поле пустым.');
      }
    }

    if (closingValue !== null) {
      await insertEntry(db, {
        id: createId(),
        ownerUserId: userId,
        metricId: metric.id,
        periodId: currentPeriod.id,
        valueScaled: closingValue,
        occurredAt: now,
        kind: 'closing',
        direction: null,
        note: 'Финальное показание периода',
      });
    }

    await db.runAsync(
      `UPDATE metric_periods
       SET status = 'closed', ended_at = ?, note = COALESCE(note, ?)
       WHERE id = ? AND owner_user_id = ? AND status = 'active'`,
      now,
      input.note?.trim() || null,
      currentPeriod.id,
      userId,
    );

    const countRow = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM metric_periods WHERE metric_id = ? AND owner_user_id = ?',
      input.metricId,
      userId,
    );
    const periodNumber = (countRow?.total ?? 1) + 1;

    await db.runAsync(
      `INSERT INTO metric_periods
       (id, metric_id, title, reason, status, started_at, location_label, meter_serial_number, note, owner_user_id)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
      nextPeriodId,
      metric.id,
      `Период ${periodNumber}`,
      input.reason,
      now,
      input.locationLabel?.trim() || null,
      input.meterSerialNumber?.trim() || null,
      input.note?.trim() || null,
      userId,
    );

    if (openingValue !== null) {
      await insertEntry(db, {
        id: createId(),
        ownerUserId: userId,
        metricId: metric.id,
        periodId: nextPeriodId,
        valueScaled: openingValue,
        occurredAt: now,
        kind: 'opening',
        direction: null,
        note: 'Начальное значение нового периода',
      });
    }

    await db.runAsync(
      'UPDATE metrics SET updated_at = ? WHERE id = ? AND owner_user_id = ?',
      now,
      metric.id,
      userId,
    );
  });
}

export async function startGroupMetricPeriod(
  db: SQLiteDatabase,
  userId: string,
  input: StartGroupPeriodInput,
): Promise<void> {
  const metricIds = [...new Set(input.metricIds)];
  if (metricIds.length === 0) throw new Error('Выберите хотя бы один показатель.');
  const now = input.startedAt ?? new Date().toISOString();
  const groupId = createId();

  await db.withTransactionAsync(async () => {
    for (const metricId of metricIds) {
      const metric = await db.getFirstAsync<{ id: string; precision: number; mode: Metric['mode'] }>(
        'SELECT id, precision, mode FROM metrics WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL',
        metricId,
        userId,
      );
      if (!metric) continue;

      const currentPeriod = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM metric_periods
         WHERE metric_id = ? AND owner_user_id = ? AND status = 'active'
         LIMIT 1`,
        metricId,
        userId,
      );
      if (!currentPeriod) continue;

      const closingValue = toScaledValue(input.closingValues?.[metricId], metric.precision);
      const openingValue = toScaledValue(input.openingValues?.[metricId], metric.precision);
      if (metric.mode !== 'measurement') {
        if (openingValue !== null && openingValue < 0) throw new Error('Начальное значение не может быть отрицательным.');
        if (closingValue !== null && closingValue < 0) throw new Error('Финальное значение не может быть отрицательным.');
      }
      if (metric.mode === 'counter' && closingValue !== null) {
        const previous = await db.getFirstAsync<{ value_scaled: number }>(
          `SELECT value_scaled FROM metric_entries
           WHERE period_id = ? AND owner_user_id = ? AND kind != 'closing'
           ORDER BY occurred_at DESC, created_at DESC LIMIT 1`,
          currentPeriod.id,
          userId,
        );
        if (previous && closingValue < previous.value_scaled) {
          throw new Error('Финальное показание меньше предыдущего. Проверь значение или оставь поле пустым.');
        }
      }
      if (closingValue !== null) {
        await insertEntry(db, {
          id: createId(),
          ownerUserId: userId,
          metricId,
          periodId: currentPeriod.id,
          valueScaled: closingValue,
          occurredAt: now,
          kind: 'closing',
          direction: null,
          note: 'Финальное показание перед переездом',
        });
      }

      await db.runAsync(
        `UPDATE metric_periods
         SET status = 'closed', ended_at = ?, note = COALESCE(note, ?)
         WHERE id = ? AND owner_user_id = ? AND status = 'active'`,
        now,
        input.note?.trim() || 'Переезд',
        currentPeriod.id,
        userId,
      );

      const countRow = await db.getFirstAsync<{ total: number }>(
        'SELECT COUNT(*) AS total FROM metric_periods WHERE metric_id = ? AND owner_user_id = ?',
        metricId,
        userId,
      );
      const nextPeriodId = createId();

      await db.runAsync(
        `INSERT INTO metric_periods
         (id, metric_id, title, reason, status, started_at, location_label, meter_serial_number, transition_group_id, note, owner_user_id)
         VALUES (?, ?, ?, 'relocation', 'active', ?, ?, ?, ?, ?, ?)`,
        nextPeriodId,
        metricId,
        `Период ${(countRow?.total ?? 1) + 1}`,
        now,
        input.locationLabel.trim(),
        input.meterSerialNumbers?.[metricId]?.trim() || null,
        groupId,
        input.note?.trim() || 'Новый период после переезда',
        userId,
      );

      if (openingValue !== null) {
        await insertEntry(db, {
          id: createId(),
          ownerUserId: userId,
          metricId,
          periodId: nextPeriodId,
          valueScaled: openingValue,
          occurredAt: now,
          kind: 'opening',
          direction: null,
          note: 'Начальное значение после переезда',
        });
      }

      await db.runAsync('UPDATE metrics SET updated_at = ? WHERE id = ? AND owner_user_id = ?', now, metricId, userId);
    }
  });
}

export async function deleteMetricEntry(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
  entryId: string,
): Promise<void> {
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      'DELETE FROM metric_entries WHERE id = ? AND metric_id = ? AND owner_user_id = ?',
      entryId,
      metricId,
      userId,
    );

    if (result.changes === 0) {
      throw new Error('Запись уже удалена или не найдена.');
    }

    await db.runAsync(
      'UPDATE metrics SET updated_at = ? WHERE id = ? AND owner_user_id = ?',
      now,
      metricId,
      userId,
    );
  });
}

export async function updateMetric(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
  input: { name: string; categoryId: string; unit: string; icon: string; color: string },
): Promise<void> {
  const name = input.name.trim();
  const categoryId = input.categoryId.trim();
  const unit = input.unit.trim();
  if (!name) throw new Error('Укажите название показателя.');
  if (!categoryId) throw new Error('Укажите категорию показателя.');
  if (!unit) throw new Error('Укажите единицу измерения.');

  const now = new Date().toISOString();
  const result = await db.runAsync(
    'UPDATE metrics SET name = ?, category_id = ?, unit = ?, icon = ?, color = ?, updated_at = ? WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL',
    name,
    categoryId,
    unit,
    input.icon,
    input.color,
    now,
    metricId,
    userId,
  );
  if (result.changes === 0) throw new Error('Показатель не найден или уже находится в архиве.');
}

export async function updateMetricEntry(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
  entryId: string,
  input: {
    value: string;
    occurredAt: string;
    note?: string;
    categoryId?: string;
    direction?: 'expense' | 'income';
  },
): Promise<void> {
  const current = await db.getFirstAsync<{
    value_scaled: number;
    occurred_at: string;
    kind: 'opening' | 'regular' | 'closing';
    period_id: string;
    period_started_at: string;
    period_ended_at: string | null;
  }>(
    `SELECT e.value_scaled, e.occurred_at, e.kind, e.period_id,
            p.started_at AS period_started_at, p.ended_at AS period_ended_at
     FROM metric_entries e
     INNER JOIN metric_periods p ON p.id = e.period_id AND p.metric_id = e.metric_id AND p.owner_user_id = e.owner_user_id
     WHERE e.id = ? AND e.metric_id = ? AND e.owner_user_id = ?`,
    entryId,
    metricId,
    userId,
  );
  if (!current) throw new Error('Запись уже удалена или не найдена.');

  const metric = await db.getFirstAsync<{
    mode: Metric['mode'];
    precision: number;
  }>(
    'SELECT mode, precision FROM metrics WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL',
    metricId,
    userId,
  );
  if (!metric) throw new Error('Показатель не найден.');

  const valueScaled = toScaledValue(input.value, metric.precision);
  if (valueScaled === null) throw new Error('Введите значение.');
  if (metric.mode !== 'measurement' && valueScaled < 0) {
    throw new Error('Для этого типа показателя значение не может быть отрицательным.');
  }
  if (metric.mode === 'event' && !input.direction) {
    throw new Error('Выберите тип операции: доход или расход.');
  }
  if (metric.mode !== 'event' && input.direction) {
    throw new Error('Доходы и расходы доступны только для финансовых показателей.');
  }
  const occurredAt = new Date(input.occurredAt);
  if (!Number.isFinite(occurredAt.getTime())) throw new Error('Укажите корректную дату записи.');

  const periodStart = new Date(current.period_started_at).getTime();
  if (Number.isFinite(periodStart) && occurredAt.getTime() < periodStart) {
    throw new Error('Дата записи не может быть раньше начала периода.');
  }
  const periodEnd = current.period_ended_at ? new Date(current.period_ended_at).getTime() : null;
  if (periodEnd !== null && Number.isFinite(periodEnd) && occurredAt.getTime() > periodEnd) {
    throw new Error('Дата записи не может быть позже окончания периода.');
  }

  if (metric.mode === 'counter') {
    const rows = await db.getAllAsync<{ value_scaled: number; occurred_at: string; created_at: string }>(
      'SELECT value_scaled, occurred_at, created_at FROM metric_entries WHERE metric_id = ? AND period_id = ? AND owner_user_id = ? AND id != ? ORDER BY occurred_at ASC, created_at ASC',
      metricId,
      current.period_id,
      userId,
      entryId,
    );
    const instant = occurredAt.getTime();
    const previousRows = rows.filter((row) => new Date(row.occurred_at).getTime() <= instant);
    const previous = previousRows[previousRows.length - 1];
    const next = rows.find((row) => new Date(row.occurred_at).getTime() > instant);
    if (previous && valueScaled < previous.value_scaled) {
      throw new Error('Показание не может быть меньше предыдущего.');
    }
    if (next && valueScaled > next.value_scaled) {
      throw new Error('Показание не может быть больше следующего.');
    }
  }

  const result = await db.runAsync(
    'UPDATE metric_entries SET value_scaled = ?, occurred_at = ?, note = ?, category_id = ?, direction = ?, updated_at = ? WHERE id = ? AND metric_id = ? AND owner_user_id = ?',
    valueScaled,
    occurredAt.toISOString(),
    input.note?.trim() || null,
    input.categoryId?.trim() || null,
    metric.mode === 'event' ? input.direction ?? 'expense' : null,
    new Date().toISOString(),
    entryId,
    metricId,
    userId,
  );
  if (result.changes === 0) throw new Error('Запись не удалось обновить.');
}

export async function deleteMetricPeriod(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
  periodId: string,
): Promise<void> {
  const result = await db.runAsync(
    'DELETE FROM metric_periods WHERE id = ? AND metric_id = ? AND owner_user_id = ?',
    periodId,
    metricId,
    userId,
  );
  if (result.changes === 0) throw new Error('Период уже удалён или не найден.');
}

export async function deleteMetric(
  db: SQLiteDatabase,
  userId: string,
  metricId: string,
): Promise<void> {
  const result = await db.runAsync(
    'DELETE FROM metrics WHERE id = ? AND owner_user_id = ?',
    metricId,
    userId,
  );
  if (result.changes === 0) throw new Error('Показатель уже удалён или не найден.');
}

export async function archiveMetric(db: SQLiteDatabase, userId: string, metricId: string) {
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE metrics SET archived_at = ?, updated_at = ? WHERE id = ? AND owner_user_id = ? AND archived_at IS NULL',
    now,
    now,
    metricId,
    userId,
  );
}
