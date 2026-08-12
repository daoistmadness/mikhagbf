export type AdminRoleAction = 'grant' | 'revoke';
export type SupportedAdminStage = 'local' | 'e2e' | 'staging' | 'production';

export const REMOTE_DATABASES = {
  staging: {
    name: 'gbf-account-db-staging',
    id: 'a7194219-a4cf-40b6-9e26-112c74a255f2'
  },
  production: {
    name: 'gbf-account-db',
    id: '4208d1ff-4b33-43b3-a8e5-900b43ee37cf'
  }
} as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseUserId(value: string | undefined) {
  if (!value || !UUID_PATTERN.test(value)) {
    throw new Error('User ID must be a canonical UUID. Recovery tokens and session IDs are not accepted.');
  }
  return value.toLowerCase();
}

export function redactUserId(userId: string) {
  return `${userId.slice(0, 8)}…${userId.slice(-4)}`;
}

export function readUserSql(userId: string) {
  const id = parseUserId(userId);
  return `SELECT id, role, (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admin_count FROM users WHERE id = '${id}'`;
}

export function roleMutationSql(action: AdminRoleAction, userId: string, allowNoAdmin = false) {
  const id = parseUserId(userId);
  if (action === 'grant') {
    return `UPDATE users SET role = 'admin', updated_at = unixepoch() * 1000 WHERE id = '${id}'`;
  }
  if (allowNoAdmin) {
    return `UPDATE users SET role = 'user', updated_at = unixepoch() * 1000 WHERE id = '${id}' AND role = 'admin'`;
  }
  return `UPDATE users SET role = 'user', updated_at = unixepoch() * 1000 WHERE id = '${id}' AND role = 'admin' AND EXISTS (SELECT 1 FROM users AS other_admin WHERE other_admin.role = 'admin' AND other_admin.id <> users.id)`;
}

export function productionConfirmation(action: AdminRoleAction) {
  return `${action.toUpperCase()} admin IN production/${REMOTE_DATABASES.production.name}`;
}

export function noAdminOverrideConfirmation(userId: string) {
  return `ALLOW NO ADMIN ${redactUserId(parseUserId(userId))}`;
}

export type AdminRoleRow = {
  id: string;
  role: 'user' | 'admin';
  admin_count: number;
};

export function assertRoleReadback(
  action: AdminRoleAction,
  row: AdminRoleRow | undefined,
  allowNoAdmin = false
) {
  if (!row) throw new Error('The selected user does not exist in the verified database.');
  const expected = action === 'grant' ? 'admin' : 'user';
  if (row.role !== expected) {
    if (action === 'revoke' && !allowNoAdmin && row.role === 'admin' && row.admin_count === 1) {
      throw new Error('Refused to revoke the final administrator. Use the explicit no-admin override only when intentionally accepting zero administrators.');
    }
    throw new Error(`Role readback did not confirm the requested ${expected} role.`);
  }
  return row;
}
