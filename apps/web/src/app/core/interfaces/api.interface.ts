export interface AddResult {
  id: string;
  status: boolean;
}

export interface StatusResult {
  status: boolean;
}

export interface ApiErrorBody {
  code: number;
  status: number;
  message: string;
  details?: { field?: string; message: string }[];
  traceId?: string;
}

export interface SessionExpiry {
  expiresInSeconds: number;
}
