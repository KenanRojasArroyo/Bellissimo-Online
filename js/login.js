import { auth } from "./firebase-config.js";
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { montarFooter } from "./layout.js";

montarFooter({ contenedorId: "master-footer", basePath: "." });

const btnGoogle = document.getElementById("btn-google");
const alertaLogin = document.getElementById("login-error");

// Si ya hay sesion activa, redirigir directo a registros
onAuthStateChanged(auth, (user) => {
    if (user) {
        window.location.replace("registros.html");
    }
});

btnGoogle.addEventListener("click", async () => {
    btnGoogle.disabled = true;
    if (alertaLogin) alertaLogin.classList.add("d-none");

    try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({
            prompt: "select_account"
        });

        await signInWithPopup(auth, provider);
        window.location.replace("registros.html");
    } catch (error) {
        btnGoogle.disabled = false;
        if (alertaLogin) {
            alertaLogin.textContent = "No se pudo iniciar sesión con Google. Intenta de nuevo.";
            alertaLogin.classList.remove("d-none");
        }
    }
});