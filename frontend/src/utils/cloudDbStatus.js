/**
 * Derives UI status label, indicator color, schema-gap flags, and backend
 * service-role warning state from the `/health/db` response payload.
 *
 * Keeps schema completeness separate from backend `SUPABASE_SERVICE_ROLE_KEY`
 * configuration so a complete schema never displays "Schema Incomplete".
 */
export function getCloudDbStatusDisplay(dbStatus) {
  if (!dbStatus || typeof dbStatus !== 'object') {
    return {
      label: 'Unreachable',
      dotColor: 'var(--danger)',
      hasSchemaGaps: false,
      missingTables: [],
      missingColumns: [],
      missingRpcs: [],
      isServiceRoleMissing: false,
      restrictedObjects: [],
    };
  }

  const missingTables = Array.isArray(dbStatus.missing_tables) ? dbStatus.missing_tables : [];
  const missingColumns = Array.isArray(dbStatus.missing_columns) ? dbStatus.missing_columns : [];
  const missingRpcs = Array.isArray(dbStatus.missing_rpcs) ? dbStatus.missing_rpcs : [];
  const restrictedObjects = Array.isArray(dbStatus.restricted_objects) ? dbStatus.restricted_objects : [];

  const hasSchemaGaps =
    missingTables.length > 0 || missingColumns.length > 0 || missingRpcs.length > 0;

  const isServiceRoleMissing =
    dbStatus.configured !== false &&
    dbStatus.connected !== false &&
    (dbStatus.service_role_configured === false || restrictedObjects.length > 0);

  if (dbStatus.status === 'unconfigured') {
    return {
      label: 'Not Configured',
      dotColor: 'var(--danger)',
      hasSchemaGaps: false,
      missingTables,
      missingColumns,
      missingRpcs,
      isServiceRoleMissing: false,
      restrictedObjects,
    };
  }

  if (dbStatus.status === 'unreachable' || dbStatus.connected === false) {
    return {
      label: 'Unreachable',
      dotColor: 'var(--danger)',
      hasSchemaGaps: false,
      missingTables,
      missingColumns,
      missingRpcs,
      isServiceRoleMissing: false,
      restrictedObjects,
    };
  }

  if (hasSchemaGaps) {
    return {
      label: 'Connected (Schema Incomplete)',
      dotColor: '#d97706',
      hasSchemaGaps: true,
      missingTables,
      missingColumns,
      missingRpcs,
      isServiceRoleMissing,
      restrictedObjects,
    };
  }

  return {
    label: 'Connected',
    dotColor: isServiceRoleMissing ? '#d97706' : 'var(--success, #16a34a)',
    hasSchemaGaps: false,
    missingTables,
    missingColumns,
    missingRpcs,
    isServiceRoleMissing,
    restrictedObjects,
  };
}
