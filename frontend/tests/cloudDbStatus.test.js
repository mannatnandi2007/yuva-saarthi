import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCloudDbStatusDisplay } from '../src/utils/cloudDbStatus.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('displays Connected with no warnings when live health is connected and service role is configured', () => {
  const result = getCloudDbStatusDisplay({
    status: 'connected',
    configured: true,
    connected: true,
    service_role_configured: true,
    missing_tables: [],
    missing_columns: [],
    missing_rpcs: [],
    restricted_objects: [],
  });

  assert.equal(result.label, 'Connected');
  assert.equal(result.dotColor, 'var(--success, #16a34a)');
  assert.equal(result.hasSchemaGaps, false);
  assert.equal(result.isServiceRoleMissing, false);
});

test('never shows Schema Incomplete when schema is complete but service_role_configured is false (degraded)', () => {
  const result = getCloudDbStatusDisplay({
    status: 'degraded',
    configured: true,
    connected: true,
    service_role_configured: false,
    missing_tables: [],
    missing_columns: [],
    missing_rpcs: [],
    restricted_objects: [
      'shared_summaries (requires backend SUPABASE_SERVICE_ROLE_KEY)',
      'match_rag_documents (requires backend SUPABASE_SERVICE_ROLE_KEY)',
    ],
  });

  assert.equal(result.label, 'Connected');
  assert.doesNotMatch(result.label, /Schema Incomplete/i);
  assert.equal(result.hasSchemaGaps, false);
  assert.equal(result.isServiceRoleMissing, true);
  assert.equal(result.restrictedObjects.length, 2);
});

test('shows separate backend configuration warning when status is connected but service_role_configured is false', () => {
  const result = getCloudDbStatusDisplay({
    status: 'connected',
    configured: true,
    connected: true,
    service_role_configured: false,
    missing_tables: [],
    missing_columns: [],
    missing_rpcs: [],
    restricted_objects: [],
  });

  assert.equal(result.label, 'Connected');
  assert.equal(result.hasSchemaGaps, false);
  assert.equal(result.isServiceRoleMissing, true);
});

test('shows Connected (Schema Incomplete) when tables, columns, or RPCs are genuinely missing', () => {
  const result = getCloudDbStatusDisplay({
    status: 'degraded',
    configured: true,
    connected: true,
    service_role_configured: true,
    missing_tables: ['shared_summaries'],
    missing_columns: ['sessions.heading'],
    missing_rpcs: ['match_rag_documents'],
    restricted_objects: [],
  });

  assert.equal(result.label, 'Connected (Schema Incomplete)');
  assert.equal(result.hasSchemaGaps, true);
  assert.deepEqual(result.missingTables, ['shared_summaries']);
  assert.deepEqual(result.missingColumns, ['sessions.heading']);
  assert.deepEqual(result.missingRpcs, ['match_rag_documents']);
  assert.equal(result.isServiceRoleMissing, false);
});

test('handles unconfigured and unreachable payloads accurately', () => {
  const unconfigured = getCloudDbStatusDisplay({
    status: 'unconfigured',
    configured: false,
    connected: false,
  });
  assert.equal(unconfigured.label, 'Not Configured');
  assert.equal(unconfigured.dotColor, 'var(--danger)');

  const unreachable = getCloudDbStatusDisplay({
    status: 'unreachable',
    configured: true,
    connected: false,
  });
  assert.equal(unreachable.label, 'Unreachable');
  assert.equal(unreachable.dotColor, 'var(--danger)');
});

test('SettingsPage delegates status mapping to getCloudDbStatusDisplay instead of hardcoding degraded -> Schema Incomplete', () => {
  const settingsPath = path.resolve(__dirname, '../src/pages/SettingsPage.jsx');
  const src = fs.readFileSync(settingsPath, 'utf-8');
  assert.match(src, /getCloudDbStatusDisplay\(dbStatus\)/);
  assert.doesNotMatch(src, /Connected \(Schema Incomplete\)/);
  assert.match(src, /Backend configuration warning:/);
});
