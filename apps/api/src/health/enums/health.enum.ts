export enum HEALTH_ROUTE {
  BASE = 'health',
  READY = 'ready',
}

export enum HEALTH_STATUS {
  OK = 'OK',
  UNAVAILABLE = 'UNAVAILABLE',
  SHUTTING_DOWN = 'SHUTTING_DOWN',
}

export enum DEPENDENCY_STATUS {
  UP = 'UP',
  DOWN = 'DOWN',
  UNKNOWN = 'UNKNOWN',
}
