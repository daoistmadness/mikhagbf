import { apiError } from './api-response';
import type { UserRole } from '../db/schema';

export type AdministratorContext = {
  user: { role: UserRole };
};

export function isAdministrator(auth: AdministratorContext) {
  return auth.user.role === 'admin';
}

export function requireAdministrator(auth: AdministratorContext) {
  return isAdministrator(auth) ? null : apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
}
