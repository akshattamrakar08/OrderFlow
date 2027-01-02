import { BEHAVIOUR_TYPE } from '@datastore';
import { CUSTOMER_ROUTE } from '../customers/enums/customers.enum';
import { SWAGGER_ROUTE } from '../common/enums/api.enum';
import { PAYMENT_ROUTE } from '../payments/enums/payments.enum';
import { HEALTH_ROUTE } from '../health/enums/health.enum';
import { AUTH_ROUTE } from '../users/enums/auth.enum';
import type { AccessRule } from './access-rule.interface';
import { ACCESS_MODE, ROUTE_MATCH } from './access.enum';

const POST = ['POST'];
const route = (...segments: string[]): string => `/${segments.join('/')}`;

/**
 * Who may call what. The first matching rule wins. A route that matches no rule needs a signed-in
 * user of any kind, so a new module is protected without adding anything here. Add a rule only to
 * open a route up, or to limit it to some kinds of user. */
export const DEFAULT_ACCESS_RULES: AccessRule[] = [
  { path: route(HEALTH_ROUTE.BASE), match: ROUTE_MATCH.PREFIX, mode: ACCESS_MODE.PUBLIC },
  { path: route(SWAGGER_ROUTE.DOCS), match: ROUTE_MATCH.PREFIX, mode: ACCESS_MODE.PUBLIC },
  {
    path: route(AUTH_ROUTE.BASE),
    match: ROUTE_MATCH.PREFIX,
    methods: POST,
    mode: ACCESS_MODE.PUBLIC,
  },
  {
    path: route(PAYMENT_ROUTE.BASE, PAYMENT_ROUTE.WEBHOOKS),
    match: ROUTE_MATCH.PREFIX,
    methods: POST,
    mode: ACCESS_MODE.PUBLIC,
  },
  {
    path: route(CUSTOMER_ROUTE.BASE, CUSTOMER_ROUTE.REGISTER),
    match: ROUTE_MATCH.EXACT,
    methods: POST,
    mode: ACCESS_MODE.PUBLIC,
  },
  {
    path: route(CUSTOMER_ROUTE.BASE, CUSTOMER_ROUTE.CONFIRM),
    match: ROUTE_MATCH.EXACT,
    methods: POST,
    mode: ACCESS_MODE.PUBLIC,
  },
  {
    path: route(CUSTOMER_ROUTE.BASE, CUSTOMER_ROUTE.RESEND_CONFIRMATION),
    match: ROUTE_MATCH.EXACT,
    methods: POST,
    mode: ACCESS_MODE.PUBLIC,
  },
  {
    path: route(CUSTOMER_ROUTE.BASE, CUSTOMER_ROUTE.ME),
    match: ROUTE_MATCH.PREFIX,
    mode: ACCESS_MODE.AUTHENTICATED,
    personas: [BEHAVIOUR_TYPE.CUSTOMER],
  },
];

/**
 * What a route that matches no rule gets: a signed-in user of any kind. Forgetting a rule can
 * therefore never leave a route open.
 */
export const FALLBACK_ACCESS_RULE: Pick<AccessRule, 'mode'> = { mode: ACCESS_MODE.AUTHENTICATED };
