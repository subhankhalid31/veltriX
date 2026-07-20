import { createContext, useContext, useEffect, useState, useCallback } from "react";
import api, { apiErrorMessage } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem("les_user");
    return stored ? JSON.parse(stored) : null;
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("les_token");
    if (!token) {
      setReady(true);
      return;
    }
    api
      .get("/auth/me")
      .then(() => setReady(true))
      .catch(() => {
        localStorage.removeItem("les_token");
        localStorage.removeItem("les_user");
        setUser(null);
        setReady(true);
      });
  }, []);

  const login = useCallback(async (cnic, password) => {
    try {
      const { data } = await api.post("/auth/login", { cnic, password });
      localStorage.setItem("les_token", data.token);
      localStorage.setItem("les_user", JSON.stringify(data.user));
      setUser(data.user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err) };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("les_token");
    localStorage.removeItem("les_user");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, ready }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
