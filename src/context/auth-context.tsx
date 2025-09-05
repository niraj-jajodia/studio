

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
import { auth, db } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { UserDetails, Order } from '@/lib/types';
import { getUserDetails, setUserDetails, updateUserDetails as updateUserDetailsFirebase, uploadProfilePicture as uploadProfilePictureFirebase, sendExpiryNotifications } from '@/data/firebase-data';
import { get, ref, remove, set } from 'firebase/database';
import { getEmployees, updateEmployee } from '@/data/employee-data';

type ImportProgress = { processed: number, total: number } | null;

interface AuthContextType {
  user: User | null;
  userDetails: UserDetails | null;
  loading: boolean;
  isNavigating: boolean;
  setIsNavigating: React.Dispatch<React.SetStateAction<boolean>>;
  orderToDuplicate: Order | null;
  setOrderToDuplicate: React.Dispatch<React.SetStateAction<Order | null>>;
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
  isNavigating: false,
  setIsNavigating: () => {},
  orderToDuplicate: null,
  setOrderToDuplicate: () => {},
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
  const [isNavigating, setIsNavigating] = useState(false);
  const [orderToDuplicate, setOrderToDuplicate] = useState<Order | null>(null);
  const router = useRouter();

  const fetchUserDetails = useCallback(async (firebaseUser: User) => {
    let details = await getUserDetails(firebaseUser.uid);
    if (details) {
        setUserDetailsState(details);
        // Check for expiring licenses for admins/managers
        if (details.role === 'Admin' || details.role === 'Manager') {
            await sendExpiryNotifications();
        }
    } else {
        // If user details are not found by UID, check for a pre-existing record by email
        // This handles the first login after an admin creates the employee record
        const emailKey = firebaseUser.email!.replace(/\./g, ',');
        const tempUserRef = ref(db, `users/${emailKey}`);
        const snapshot = await get(tempUserRef);

        if (snapshot.exists()) {
            details = snapshot.val() as UserDetails;
            // Now that we have the UID, migrate the details to the UID-keyed path
            details.uid = firebaseUser.uid;
            await setUserDetails(firebaseUser.uid, details);
            // Clean up the temporary record
            await remove(tempUserRef);
            setUserDetailsState(details);
        } else {
             // If no details in DB, create a basic record
            const newUserDetails: UserDetails = {
                uid: firebaseUser.uid,
                email: firebaseUser.email!,
                displayName: firebaseUser.displayName || `${firebaseUser.email}`,
                photoURL: firebaseUser.photoURL || '',
                role: 'Employee', // Default role
                theme: 'ocean',
            };
            await setUserDetails(firebaseUser.uid, newUserDetails);
            setUserDetailsState(newUserDetails);
        }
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
    // Check if a pre-created employee record exists
    const allEmployees = await getEmployees();
    const employeeRecord = allEmployees.find(e => e.email === email && !e.uid);

    if (!employeeRecord) {
        throw new Error("Email not registered or account already exists. Please contact an administrator.");
    }
    
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // Link the auth user to the employee record
    await updateEmployee(employeeRecord.id, { uid: user.uid });

    const displayName = `${employeeRecord.firstName} ${employeeRecord.lastName}`.trim();
    await updateProfile(user, { displayName, photoURL: employeeRecord.photoURL });

    const finalDetails: UserDetails = {
        uid: user.uid,
        email: user.email!,
        firstName: employeeRecord.firstName,
        lastName: employeeRecord.lastName,
        displayName: displayName,
        contactNumber: employeeRecord.contactNumber,
        photoURL: employeeRecord.photoURL,
        role: employeeRecord.jobTitle as UserDetails['role'],
        theme: 'ocean',
    };
    
    await setUserDetails(user.uid, finalDetails);
    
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

  const value = { 
    user, 
    userDetails, 
    loading, 
    isNavigating, 
    setIsNavigating, 
    login, 
    signup, 
    logout, 
    updateUser, 
    uploadProfilePicture, 
    importProgress, 
    setImportProgress,
    orderToDuplicate,
    setOrderToDuplicate
  };

  return (
    <AuthContext.Provider value={value}>
        {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};
