import type { SignInPersona } from '../users/interfaces/users.interface';
import type { ACCESS_MODE, ROUTE_MATCH } from './access.enum';

export interface AccessRule {
  path: string;
  match: ROUTE_MATCH;
  methods?: string[];
  mode: ACCESS_MODE;
  personas?: SignInPersona[];
}
