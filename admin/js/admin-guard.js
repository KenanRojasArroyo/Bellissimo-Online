import { auth, db } from "../../js/firebase-config.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export function escaparHtml(texto) {
    const div = document.createElement("div");
    div.textContent = texto ?? "";
    return div.innerHTML;
}

export function obtenerFechaHoy() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const dia = String(hoy.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

// Extrae solo el primer nombre (o la parte inicial del correo si no hay nombre)
function obtenerPrimerNombre(nombreCompleto, correo = "") {
    const limpio = (nombreCompleto || "").trim();
    if (limpio) {
        return limpio.split(/\s+/)[0];
    }
    if (correo) {
        return correo.split("@")[0];
    }
    return "Admin";
}

export function iniciarRelojYFecha() {
    const fechaEl = document.getElementById("fecha-actual");
    const relojEl = document.getElementById("reloj-vivo");

    if (fechaEl) {
        fechaEl.textContent = obtenerFechaHoy();
    }

    const actualizarHora = () => {
        if (relojEl) {
            relojEl.textContent = new Date().toLocaleTimeString("es-MX", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            });
        }
    };

    actualizarHora();
    setInterval(actualizarHora, 1000);
}

export function configurarLogout() {
    const btnLogout = document.getElementById("btn-logout");
    if (!btnLogout) return;

    btnLogout.addEventListener("click", async () => {
        await signOut(auth);
        window.location.replace("../index.html");
    });
}

export function requerirAdmin(onAutorizado) {
    iniciarRelojYFecha();
    configurarLogout();

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.replace("../index.html");
            return;
        }

        try {
            const empSnap = await getDoc(doc(db, "empleados", user.uid));
            if (!empSnap.exists() || empSnap.data().rol !== "admin") {
                window.location.replace("../registros.html");
                return;
            }

            const datosAdmin = { uid: user.uid, ...empSnap.data() };
            const nombreEl = document.getElementById("admin-nombre");
            if (nombreEl) {
                nombreEl.textContent = obtenerPrimerNombre(
                    datosAdmin.nombre || user.displayName,
                    datosAdmin.correo || user.email
                );
            }

            if (typeof onAutorizado === "function") {
                await onAutorizado(datosAdmin);
            }
        } catch (error) {
            console.error(error);
            window.location.replace("../registros.html");
        }
    });
}