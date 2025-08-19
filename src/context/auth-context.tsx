
"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';

// This context is no longer used but kept to prevent breaking imports temporarily.
// It will be fully removed in a subsequent step.

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulate a logged-in user to bypass auth checks
    setUser({} as User); 
    setLoading(false);
  }, []);

  const logout = async () => {
     setUser(null);
  };

  const value = { user, loading, logout };

  return (
    <AuthContext.Provider value={value}>
        {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  // Return a mock user to avoid breaking components that use this hook.
  return {
    user: {} as User,
    loading: false,
    logout: async () => {}
  };
};
