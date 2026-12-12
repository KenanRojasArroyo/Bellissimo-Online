import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCvzDT_wXvnhFzNinI2Hi7mxxCIfZXnFDk",
    authDomain: "bellissimo-checador.firebaseapp.com",
    projectId: "bellissimo-checador",
    storageBucket: "bellissimo-checador.firebasestorage.app",
    messagingSenderId: "950376739729",
    appId: "1:950376739729:web:eea227ac0ac41f95526030",
    measurementId: "G-8EECV960FS"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);