

// @ts-nocheck
import { initializeApp, getApp, getApps } from "firebase/app";
import { getDatabase, ref } from "firebase/database";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    projectId: "juordermanagement",
    appId: "1:17922625383:web:2e1494fd84054c9e89a9c2",
    storageBucket: "gs://juordermanagement.firebasestorage.app",
    apiKey: "AIzaSyAzwtwQ27qwr497NXSNflpWcusXUznoR3I",
    authDomain: "juordermanagement.firebaseapp.com",
    measurementId: "G-WH2MD49058",
    messagingSenderId: "17922625383",
    databaseURL: "https://juordermanagement-default-rtdb.firebaseio.com",
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getDatabase(app);
const storage = getStorage(app);
const auth = getAuth(app);
const productionPlanRef = ref(db, 'productionPlan');


export { db, storage, auth, productionPlanRef };
