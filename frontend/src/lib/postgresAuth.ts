// src/lib/postgresAuth.ts
export interface PostgresUser {
  id: number;
  email: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  role: string;
  empresa_id?: number | null;
  empresa_nombre?: string;
  empresa_codigo?: string;
  is_super_admin?: boolean;
  created_at?: string;
}

const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export const AUTH_STORAGE_KEY = 'authToken';

export const getStoredToken = (): string | null =>
  localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);

export const clearStoredToken = () => {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
};

export const saveStoredToken = (token: string, remember = true) => {
  clearStoredToken();
  if (remember) {
    localStorage.setItem(AUTH_STORAGE_KEY, token);
  } else {
    sessionStorage.setItem(AUTH_STORAGE_KEY, token);
  }
};

export const loginWithPostgres = async (credentials: {
  username: string;
  password: string;
}): Promise<{ token: string; user: PostgresUser }> => {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Error en el login' }));
    throw new Error(error.message || 'Error en el login');
  }

  const data = await response.json();
  return { token: data.token, user: data.user };
};

export const getCurrentUser = async (token: string): Promise<PostgresUser> => {
  const response = await fetch(`${API_URL}/auth/profile`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error('No autorizado');
  }

  const data = await response.json();
  return data.user;
};

export const logoutFromPostgres = async (): Promise<void> => {
  return;
};
