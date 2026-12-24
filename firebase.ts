
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyA2xzA8SAkExRLs9hXf7mEs-2gel6xVVzs",
  authDomain: "kalafashion.firebaseapp.com",
  projectId: "kalafashion",
  storageBucket: "kalafashion.firebasestorage.app",
  messagingSenderId: "570695596348",
  appId: "1:570695596348:web:afc4877ea08ed17af60639",
  measurementId: "G-DT1Y2N7RMD"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app); 
