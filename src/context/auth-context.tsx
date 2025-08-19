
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
import { useTheme } from 'next-themes';

interface AuthContextType {
  user: User | null;
  userDetails: UserDetails | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<UserDetails>) => Promise<void>;
  uploadProfilePicture: (uid: string, file: File) => Promise<string>;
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
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userDetails, setUserDetailsState] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { setTheme } = useTheme();

  const fetchUserDetails = useCallback(async (firebaseUser: User) => {
    const details = await getUserDetails(firebaseUser.uid);
    if (details) {
        setUserDetailsState(details);
        if (details.theme) {
            // The theme context is separate now. We don't set it from here.
        }
    } else {
        // If no details in DB, create a basic record
        const newUserDetails: UserDetails = {
            uid: firebaseUser.uid,
            email: firebaseUser.email!,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            role: 'Salesperson', // Default role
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
    await setUserDetails(userCredential.user.uid, { email, role: 'Salesperson' });
    router.push('/');
  };


  const logout = async () => {
     await signOut(auth);
     router.push('/login');
  };

  const updateUser = async (updates: Partial<UserDetails>) => {
    if (!user) throw new Error("Not authenticated");

    // Update Firebase Auth profile
    if (updates.displayName || updates.photoURL) {
      await updateProfile(user, {
        displayName: updates.displayName,
        photoURL: updates.photoURL,
      });
    }

    // Update Realtime Database
    await updateUserDetailsFirebase(user.uid, updates);

    // Update local state
    setUserDetailsState(prev => prev ? { ...prev, ...updates } : null);
    if(updates.theme) {
       // The theme context is separate now. We don't set it from here.
    }
  };

  const uploadProfilePicture = async (uid: string, file: File): Promise<string> => {
    return uploadProfilePictureFirebase(uid, file);
  };

  const value = { user, userDetails, loading, login, signup, logout, updateUser, uploadProfilePicture };

  return (
    <AuthContext.Provider value={value}>
        {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};
