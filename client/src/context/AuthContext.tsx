import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserDTO } from '@krikbuzz/shared';
import { apiFetch } from '../services/api';

interface AuthContextValue {
  user: UserDTO | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(() => {
    const raw = localStorage.getItem('krikbuzz_user');
    return raw ? (JSON.parse(raw) as UserDTO) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('krikbuzz_token'));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch<{ user: UserDTO }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
      })
      .catch(() => {
        setUser(null);
        setToken(null);
      });
  }, [token]);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserDTO }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('krikbuzz_token', res.token);
      localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
      setToken(res.token);
      setUser(res.user);
    } finally {
      setLoading(false);
    }
  };

  const signup = async (name: string, email: string, password: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserDTO }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      localStorage.setItem('krikbuzz_token', res.token);
      localStorage.setItem('krikbuzz_user', JSON.stringify(res.user));
      setToken(res.token);
      setUser(res.user);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('krikbuzz_token');
    localStorage.removeItem('krikbuzz_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
