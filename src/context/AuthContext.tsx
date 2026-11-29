import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, SUPER_ADMIN_EMAIL } from '../lib/firebase';
import { fetchStaffUserByEmail } from '../lib/firestoreService';
import { StaffRole, StaffUser } from '../types/petshop';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  staffProfile: StaffUser | null;
  role: StaffRole | 'customer' | null;
  isStaff: boolean;
  isManagerOrAdmin: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffUser | null>(null);
  const [role, setRole] = useState<StaffRole | 'customer' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser || !firebaseUser.email) {
        setStaffProfile(null);
        setRole(null);
        setLoading(false);
        return;
      }

      const email = firebaseUser.email.toLowerCase();

      if (email === SUPER_ADMIN_EMAIL && firebaseUser.emailVerified) {
        setStaffProfile({
          email,
          name: firebaseUser.displayName || 'Administrador',
          role: 'admin',
          active: true,
        });
        setRole('admin');
        setLoading(false);
        return;
      }

      try {
        const data = await fetchStaffUserByEmail(email);
        if (data && data.active && firebaseUser.emailVerified) {
          setStaffProfile(data);
          setRole(data.role);
        } else {
          setStaffProfile(null);
          setRole('customer');
        }
      } catch {
        setStaffProfile(null);
        setRole('customer');
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const isAdmin = role === 'admin';
  const isManagerOrAdmin = role === 'admin' || role === 'manager';
  const isStaff = role === 'admin' || role === 'manager' || role === 'attendant';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        staffProfile,
        role,
        isStaff,
        isManagerOrAdmin,
        isAdmin,
        signInWithGoogle,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
