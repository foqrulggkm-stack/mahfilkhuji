import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyDWzXwBbNGoJqaltbh6SJk_TMGBUMx8czM",
  authDomain: "mahfil-khuji.firebaseapp.com",
  projectId: "mahfil-khuji",
  storageBucket: "mahfil-khuji.firebasestorage.app",
  messagingSenderId: "11030561225",
  appId: "1:11030561225:web:cd3a141f13d7800dcca818",
  measurementId: "G-V4GXBWEG2G"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
