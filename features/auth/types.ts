export type AuthStatus =
  | 'initializing'
  | 'unauthenticated'
  | 'authenticating'
  | 'authenticated'
  | 'refreshing'
  | 'error';

export type AuthUser = {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  createdAt: string;
};

export type AuthSession = {
  id: string;
  clientType: 'mobile';
  platform: 'ios' | 'android' | 'unknown';
  deviceName?: string;
  createdAt: string;
  lastUsedAt?: string;
  expiresAt: string;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
};

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  session: AuthSession;
};

export type SecureSession = {
  refreshToken: string;
  idempotencyKey: string;
};

export type ValidationError = {
  property: string;
  constraints?: Record<string, string>;
};

export type RegisterInput = {
  username: string;
  password: string;
  displayName: string;
  email?: string;
};

export type LoginInput = {
  username: string;
  password: string;
  clientType?: 'mobile';
  platform?: 'ios' | 'android' | 'unknown';
  deviceName?: string;
};

