import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';
import { authApi, ApiError } from './api';
import {
  clearSecureSession,
  getSecureSession,
  setSecureSession,
} from './tokenStorage';
import type {
  AuthStatus,
  AuthUser,
  LoginInput,
  RegisterInput,
  TokenPair,
} from './types';

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  getAccessToken: () => string | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export class RegistrationAutoLoginError extends Error {
  constructor() {
    super(
      'Аккаунт создан, но автоматически войти не удалось. Попробуйте войти вручную.',
    );
    this.name = 'RegistrationAutoLoginError';
  }
}

function createIdempotencyKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('initializing');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<boolean> | null>(null);

  const clearSession = useCallback(async () => {
    accessTokenRef.current = null;
    await clearSecureSession();
    setUser(null);
    setError(null);
    setStatus('unauthenticated');
  }, []);

  const applyTokenPair = useCallback(async (pair: TokenPair) => {
    const current = await getSecureSession();
    await setSecureSession({
      refreshToken: pair.refreshToken,
      idempotencyKey:
        current?.idempotencyKey && pair.refreshToken === current.refreshToken
          ? current.idempotencyKey
          : createIdempotencyKey(),
    });
    accessTokenRef.current = pair.accessToken;
  }, []);

  const authenticate = useCallback(async (input: LoginInput) => {
    const pair = await authApi.login({
      ...input,
      clientType: 'mobile',
      platform:
        Platform.OS === 'ios' || Platform.OS === 'android'
          ? Platform.OS
          : 'unknown',
    });

    await applyTokenPair(pair);
    try {
      const nextUser = await authApi.me(pair.accessToken);
      setUser(nextUser);
      setError(null);
      setStatus('authenticated');
      return nextUser;
    } catch (caught) {
      accessTokenRef.current = null;
      await clearSecureSession();
      throw caught;
    }
  }, [applyTokenPair]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const promise = (async () => {
      setStatus((current) =>
        current === 'authenticated' ? 'refreshing' : current,
      );
      const session = await getSecureSession();
      if (!session) {
        await clearSession();
        return false;
      }

      try {
        const pair = await authApi.refresh(
          session.refreshToken,
          session.idempotencyKey,
        );
        accessTokenRef.current = pair.accessToken;
        await setSecureSession({
          refreshToken: pair.refreshToken,
          idempotencyKey: createIdempotencyKey(),
        });
        const nextUser = await authApi.me(pair.accessToken);
        setUser(nextUser);
        setError(null);
        setStatus('authenticated');
        return true;
      } catch (caught) {
        if (
          caught instanceof ApiError &&
          (caught.status === 400 || caught.status === 401)
        ) {
          await clearSession();
        } else {
          setUser(null);
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Не удалось проверить текущую сессию.',
          );
          setStatus('unauthenticated');
        }
        return false;
      }
    })();

    refreshPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      refreshPromiseRef.current = null;
    }
  }, [clearSession]);

  const getAccessToken = useCallback(() => accessTokenRef.current, []);

  const restoreSession = useCallback(async () => {
    setStatus('initializing');
    const session = await getSecureSession();
    if (!session) {
      setUser(null);
      setStatus('unauthenticated');
      return;
    }

    await refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    queueMicrotask(() => {
      void restoreSession();
    });
  }, [restoreSession]);

  const login = useCallback(async (input: LoginInput) => {
    setStatus('authenticating');
    setError(null);
    try {
      await authenticate(input);
    } catch (caught) {
      const message =
        caught instanceof ApiError
          ? caught.status === 401
            ? 'Неверное имя пользователя или пароль.'
            : caught.message
          : 'Не удалось войти. Повторите попытку.';
      setError(message);
      setStatus('error');
      throw caught instanceof ApiError ? caught : new ApiError(0, message);
    }
  }, [authenticate]);

  const register = useCallback(async (input: RegisterInput) => {
    setStatus('authenticating');
    setError(null);
    try {
      await authApi.register(input);
      try {
        return await authenticate({
          username: input.username,
          password: input.password,
        });
      } catch {
        accessTokenRef.current = null;
        await clearSecureSession();
        setUser(null);
        throw new RegistrationAutoLoginError();
      }
    } catch (caught) {
      if (caught instanceof RegistrationAutoLoginError) {
        setError(caught.message);
        setStatus('unauthenticated');
        throw caught;
      }
      const message =
        caught instanceof ApiError
          ? caught.status === 409
            ? 'Это имя пользователя уже занято.'
            : caught.message
          : 'Не удалось зарегистрироваться. Повторите попытку.';
      setError(message);
      setStatus('error');
      throw caught instanceof ApiError ? caught : new ApiError(0, message);
    }
  }, [authenticate]);

  const logout = useCallback(async () => {
    const accessToken = accessTokenRef.current;
    if (accessToken) {
      try {
        await authApi.logout(accessToken);
      } catch {
        // Local session cleanup must succeed even when logout is offline.
      }
    }
    await clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        error,
        login,
        register,
        logout,
        restoreSession,
        refreshSession,
        getAccessToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

