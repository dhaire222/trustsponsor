import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'trustsponsor_auth_token';

export const API_BASE =
  (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://api.trustsponsor.example').replace(
    /\/+$/,
    ''
  );

export async function getStoredToken(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(TOKEN_KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function setStoredToken(token: string): Promise<void> {
  const trimmed = token.trim();
  if (!trimmed) {
    await AsyncStorage.removeItem(TOKEN_KEY);
    return;
  }
  await AsyncStorage.setItem(TOKEN_KEY, trimmed);
}

export async function apiRequest<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...init,
    headers,
  });

  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && (data.message || data.error)) ||
      `HTTP ${response.status}`;
    throw new Error(message);
  }

  return data as T;
}
