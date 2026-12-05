// A failed title query in several states should not consume all subsequent
// state requests. Re-open after six hours; a later successful cell clears it.
// Only transient upstream failures qualify, never empty successful searches.
export function roleCooldowns(rows, now = new Date()) {
  const time = +now, roles = new Map(), blocked = new Map();
  for (const row of rows) {
    if (row.source !== 'adzuna') continue;
    const role = roles.get(row.canonical_role) || { success: -Infinity, failures: [] };
    const success = Date.parse(row.last_success_at);
    if (success <= time) role.success = Math.max(role.success, success);
    const failure = Date.parse(row.last_failure_at);
    if (/^source_(?:5\d\d|0)$/.test(row.last_error || '') && failure <= time
      && failure > time - 24 * 3600000) role.failures.push({ state: row.state_code, time: failure });
    roles.set(row.canonical_role, role);
  }
  for (const [id, role] of roles) {
    const failures = role.failures.filter(failure => failure.time > role.success);
    const until = Math.max(...failures.map(failure => failure.time)) + 6 * 3600000;
    if (new Set(failures.map(failure => failure.state)).size >= 3 && until > time)
      blocked.set(id, new Date(until).toISOString());
  }
  return blocked;
}
