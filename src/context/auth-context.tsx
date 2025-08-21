

"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { 
    onAuthStateChanged, 
    signOut, 
    type User, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword,
    updateProfile,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { UserDetails } from '@/lib/types';
import { getUserDetails, setUserDetails, updateUserDetails as updateUserDetailsFirebase, uploadProfilePicture as uploadProfilePictureFirebase } from '@/data/firebase-data';
import { ThemeName } from '@/lib/themes';

type ImportProgress = { processed: number, total: number } | null;

interface AuthContextType {
  user: User | null;
  userDetails: UserDetails | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<UserDetails>) => Promise<void>;
  uploadProfilePicture: (uid: string, file: File) => Promise<string>;
  importProgress: ImportProgress;
  setImportProgress: React.Dispatch<React.SetStateAction<ImportProgress>>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userDetails: null,
  loading: true,
  login: async () => {},
  signup: async () => {},
  logout: async () => {},
  updateUser: async () => {},
  uploadProfilePicture: async () => '',
  importProgress: null,
  setImportProgress: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userDetails, setUserDetailsState] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [importProgress, setImportProgress] = useState<ImportProgress>(null);
  const router = useRouter();

  const fetchUserDetails = useCallback(async (firebaseUser: User) => {
    const details = await getUserDetails(firebaseUser.uid);
    if (details) {
        setUserDetailsState(details);
    } else {
        // If no details in DB, create a basic record
        const newUserDetails: UserDetails = {
            uid: firebaseUser.uid,
            email: firebaseUser.email!,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            role: 'Sales', // Default role
            theme: 'default',
        };
        await setUserDetails(firebaseUser.uid, newUserDetails);
        setUserDetailsState(newUserDetails);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUser(user);
        await fetchUserDetails(user);
      } else {
        setUser(null);
        setUserDetailsState(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [fetchUserDetails]);

  const login = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
    router.push('/');
  };
  
  const signup = async (email: string, password: string) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    // You might want to ask for first/last name on signup and set displayName here
    await setUserDetails(userCredential.user.uid, { email, role: 'Sales', theme: 'default' });
    router.push('/');
  };


  const logout = async () => {
     await signOut(auth);
     router.push('/login');
  };

  const updateUser = async (updates: Partial<UserDetails>) => {
    if (!user) throw new Error("Not authenticated");

    // Update Firebase Auth profile if displayName or photoURL is changing
    const authUpdates: { displayName?: string; photoURL?: string } = {};
    if (updates.displayName) authUpdates.displayName = updates.displayName;
    if (updates.photoURL) authUpdates.photoURL = updates.photoURL;
    if (Object.keys(authUpdates).length > 0) {
      await updateProfile(user, authUpdates);
    }

    // Update Realtime Database
    await updateUserDetailsFirebase(user.uid, updates);

    // Update local state by merging new updates
    setUserDetailsState(prev => prev ? { ...prev, ...updates } : null);
  };

  const uploadProfilePicture = async (uid: string, file: File): Promise<string> => {
    return uploadProfilePictureFirebase(uid, file);
  };

  const value = { user, userDetails, loading, login, signup, logout, updateUser, uploadProfilePicture, importProgress, setImportProgress };

  return (
    <AuthContext.Provider value={value}>
        {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};
