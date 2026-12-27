import type { AccessRule } from './access-rule.interface';
import { FALLBACK_ACCESS_RULE } from './access-rules.constant';
import { ROUTE_MATCH } from './access.enum';

/**
 * Express matches routes ignoring case, a trailing slash and doubled slashes, so `/Customers/ME`
 * reaches the same handler as `/customers/me`. Rules are matched on the same normalized path;
 * otherwise a differently written path would skip a rule and fall through to the default.
 */
export function normalizePath(path: string): string {
  const lower = path.toLowerCase().replace(/\/{2,}/g, '/');
  return lower.length > 1 && lower.endsWith('/') ? lower.slice(0, -1) : lower;
}

function matches(rule: AccessRule, method: string, path: string): boolean {
  if (rule.methods && !rule.methods.includes(method.toUpperCase())) {
    return false;
  }
  const rulePath = normalizePath(rule.path);
  return rule.match === ROUTE_MATCH.EXACT
    ? path === rulePath
    : path === rulePath || path.startsWith(`${rulePath}/`);
}

export function findAccessRule(
  rules: AccessRule[],
  method: string,
  requestPath: string,
): Pick<AccessRule, 'mode' | 'personas'> {
  const path = normalizePath(requestPath);
  return rules.find((rule) => matches(rule, method, path)) ?? FALLBACK_ACCESS_RULE;
}
