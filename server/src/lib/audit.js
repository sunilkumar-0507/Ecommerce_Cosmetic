import { query } from '../db/pool.js';

/**
 * Record an administrative action. `exec` may be a transaction handle (tx.q) so the
 * audit entry commits or rolls back with the change it describes.
 */
export async function audit(req, action, entityType, entityId, details = null, exec = null) {
  const sql = 'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip) VALUES (?, ?, ?, ?, ?, ?)';
  const params = [req.user?.id ?? null, action, entityType, entityId == null ? null : String(entityId), details ? JSON.stringify(details) : null, req.ip ?? null];
  return exec ? exec(sql, params) : query(sql, params);
}
