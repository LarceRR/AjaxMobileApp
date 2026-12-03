import type {
  AuthUser,
  LoginInput,
  RegisterInput,
  TokenPair,
  ValidationError,
} from './types';

export class ApiError extends Error {
  status: number;
  errors?: ValidationError[];
  messages: string[];

  constructor(
    status: number,
    message: string,
    errors?: ValidationError[],
    messages?: string[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.messages = messages ?? [message];
  }
}

type ApiConfiguration = {
  baseUrl: string | null;
  error: string | null;
};

function getApiConfiguration(): ApiConfiguration {
  const value = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!value) {
    return {
      baseUrl: null,
      error:
        'Backend не настроен: задайте EXPO_PUBLIC_API_URL в .env.local.',
    };
  }

  if (/\s/.test(value)) {
    return {
      baseUrl: null,
      error: 'Некорректный EXPO_PUBLIC_API_URL: адрес не должен содержать пробелов.',
    };
  }

  try {
    const url = new URL(value);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error('Invalid API URL');
    }
    url.pathname = url.pathname.replace(/\/+$/, '');
    return { baseUrl: url.toString().replace(/\/$/, ''), error: null };
  } catch {
    return {
      baseUrl: null,
      error:
        'Некорректный EXPO_PUBLIC_API_URL. Используйте http:// или https:// без параметров и учетных данных.',
    };
  }
}

export const API_CONFIGURATION = getApiConfiguration();
export const API_BASE_URL = API_CONFIGURATION.baseUrl;
export const API_REQUEST_TIMEOUT_MS = 15_000;

type RequestOptions = {
  method?: 'GET' | 'POST' | 'DELETE';
  accessToken?: string;
  body?: unknown;
  idempotencyKey?: string;
};

async function request<T>(
  options: RequestOptions & { path: string },
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(-1, API_CONFIGURATION.error ?? 'Backend не настроен.');
  }

  const {
    path,
    method = 'GET',
    accessToken,
    body,
    idempotencyKey,
  } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (caught) {
    if (controller.signal.aborted) {
      throw new ApiError(
        0,
        'Сервер не ответил вовремя. Повторите попытку.',
      );
    }
    throw new ApiError(
      0,
      'Не удалось подключиться к серверу. Проверьте адрес backend и интернет-соединение.',
      undefined,
      [
        caught instanceof Error
          ? caught.message
          : 'Ошибка сетевого подключения',
      ],
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const payloadObject =
      payload && typeof payload === 'object'
        ? (payload as {
            statusCode?: number;
            message?: unknown;
            errors?: ValidationError[];
          })
        : null;
    const messageValues = Array.isArray(payloadObject?.message)
      ? payloadObject.message.filter(
          (item): item is string => typeof item === 'string',
        )
      : typeof payloadObject?.message === 'string'
        ? [payloadObject.message]
        : [];

    const constraintMessages = (payloadObject?.errors ?? [])
      .flatMap((item) =>
        item.constraints ? Object.values(item.constraints) : [],
      )
      .filter((item): item is string => typeof item === 'string');

    const messages = [
      ...messageValues,
      ...constraintMessages,
    ].filter((item, index, all) => all.indexOf(item) === index);

    const message =
      messages.length > 0
        ? messages.join('\n')
        : response.status === 429
          ? 'Слишком много попыток. Повторите позже.'
          : 'Не удалось выполнить запрос.';
    throw new ApiError(
      response.status,
      message,
      payloadObject?.errors,
      messages.length > 0 ? messages : [message],
    );
  }

  if (!text.trim()) {
    throw new ApiError(
      502,
      'Сервер вернул пустой ответ.',
      undefined,
      ['Сервер вернул пустой ответ.'],
    );
  }
  if (payload === null) {
    throw new ApiError(
      502,
      'Сервер вернул некорректный ответ.',
      undefined,
      ['Сервер вернул некорректный ответ.'],
    );
  }

  return payload as T;
}

export async function requestAuthenticated<T>(
  path: string,
  accessToken: string,
  options?: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown },
): Promise<T> {
  return request<T>({
    path,
    accessToken,
    method: options?.method ?? 'GET',
    body: options?.body,
  });
}

export const authApi = {
  async register(body: RegisterInput) {
    const response = await request<unknown>({
      path: '/auth/register',
      method: 'POST',
      body,
    });
    if (
      !isRecord(response) ||
      typeof response.id !== 'string' ||
      typeof response.username !== 'string' ||
      typeof response.displayName !== 'string'
    ) {
      throw new ApiError(
        502,
        'Сервер вернул некорректные данные регистрации.',
      );
    }
    return response as AuthUser;
  },
  async login(body: LoginInput) {
    const response = await request<unknown>({
      path: '/auth/login',
      method: 'POST',
      body,
    });
    if (!isTokenPair(response)) {
      throw new ApiError(
        502,
        'Сервер вернул некорректные данные авторизации.',
      );
    }
    return response;
  },
  async refresh(refreshToken: string, idempotencyKey: string) {
    const response = await request<unknown>({
      path: '/auth/refresh',
      method: 'POST',
      body: { refreshToken },
      idempotencyKey,
    });
    if (!isTokenPair(response)) {
      throw new ApiError(
        502,
        'Сервер вернул некорректные данные обновления сессии.',
      );
    }
    return response;
  },
  async me(accessToken: string) {
    const response = await request<unknown>({
      path: '/auth/me',
      method: 'GET',
      accessToken,
    });
    if (
      !isRecord(response) ||
      typeof response.id !== 'string' ||
      typeof response.username !== 'string' ||
      typeof response.displayName !== 'string'
    ) {
      throw new ApiError(
        502,
        'Сервер вернул некорректные данные профиля.',
      );
    }
    return response as AuthUser;
  },
  async logout(accessToken: string) {
    const response = await request<unknown>({
      path: '/auth/logout',
      method: 'POST',
      accessToken,
    });
    if (!isRecord(response) || response.revoked !== true) {
      throw new ApiError(
        502,
        'Сервер вернул некорректный ответ выхода.',
      );
    }
    return { revoked: true as const };
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isTokenPair(value: unknown): value is TokenPair {
  if (!isRecord(value)) return false;
  return (
    typeof value.accessToken === 'string' &&
    typeof value.refreshToken === 'string' &&
    value.tokenType === 'Bearer' &&
    typeof value.expiresIn === 'number' &&
    isRecord(value.session) &&
    typeof value.session.id === 'string'
  );
}

