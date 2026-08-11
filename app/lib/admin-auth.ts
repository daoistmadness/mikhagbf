import { apiError } from './api-response';

export type AdministratorContext = {
  env: { ADMIN_USER_ID?: string };
  user: { id: string };
};

export function isAdministrator(auth: AdministratorContext) {
  return Boolean(auth.env.ADMIN_USER_ID && auth.user.id === auth.env.ADMIN_USER_ID);
}

export function requireAdministrator(auth: AdministratorContext) {
  return isAdministrator(auth) ? null : apiError(403, 'FORBIDDEN', 'Administrator privileges required.');
}
