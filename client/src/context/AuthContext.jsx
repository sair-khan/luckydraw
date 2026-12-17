import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client.js';
import { resetSocket } from '../api/socket.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('ld_token')));

  useEffect(() => {
    if (!localStorage.getItem('ld_token')) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem('ld_token'))
      .finally(() => setLoading(false));
  }, []);

  const saveSession = useCallback((data) => {
    localStorage.setItem('ld_token', data.token);
    setUser(data.user);
    resetSocket();
  }, []);

  const login = useCallback(
    async (identifier, password) => {
      const { data } = await api.post('/auth/login', { identifier, password });
      saveSession(data);
      return data.user;
    },
    [saveSession]
  );

  // Sign-up logs the person in straight away (there is no code step).
  // method: 'email' | 'whatsapp' | 'sms'; contact is the email or the mobile number.
  const register = useCallback(
    async (name, method, contact, password) => {
      const payload = method === 'email' ? { name, method, email: contact, password } : { name, method, number: contact, password };
      const { data } = await api.post('/auth/register', payload);
      if (data.token) saveSession(data);
      return data;
    },
    [saveSession]
  );

  const verifyOtp = useCallback(
    async (email, code) => {
      const { data } = await api.post('/auth/verify-otp', { email, code });
      saveSession(data);
      return data.user;
    },
    [saveSession]
  );

  const resendOtp = useCallback(async (email) => {
    const { data } = await api.post('/auth/resend-otp', { email });
    return data;
  }, []);

  const googleLogin = useCallback(
    async (credential) => {
      const { data } = await api.post('/auth/google', { credential });
      saveSession(data);
      return data.user;
    },
    [saveSession]
  );

  const logout = useCallback(() => {
    localStorage.removeItem('ld_token');
    setUser(null);
    resetSocket();
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, verifyOtp, resendOtp, googleLogin, logout, isAdmin: user?.role === 'admin' }),
    [user, loading, login, register, verifyOtp, resendOtp, googleLogin, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
