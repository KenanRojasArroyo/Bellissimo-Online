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

export function formatearHora(fecha = new Date()) {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    const horas24 = d.getHours();
    const periodo = horas24 >= 12 ? "pm" : "am";
    const horas12 = String(horas24 % 12 || 12).padStart(2, "0");
    const minutos = String(d.getMinutes()).padStart(2, "0");
    return `${horas12}:${minutos} ${periodo}`;
}

export function iniciarRelojYFecha() {
    const fechaEl = document.getElementById("fecha-actual");
    const relojEl = document.getElementById("reloj-vivo");

    if (fechaEl) {
        fechaEl.textContent = obtenerFechaVisual();
    }

    const actualizarHora = () => {
        if (relojEl) {
            relojEl.textContent = formatearHora(new Date());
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

const MESES_CORTOS_ES = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic"
];

export function obtenerFechaVisual(fecha = new Date()) {
    const dia = fecha.getDate();
    const mes = MESES_CORTOS_ES[fecha.getMonth()];
    const anio = fecha.getFullYear();
    return `${dia} ${mes}, ${anio}`;
}

export function formatearFechaCorta(isoStr) {
    if (!isoStr || !isoStr.includes("-")) return isoStr || "--";
    const [anio, mes, dia] = isoStr.split("-");
    const idxMes = Number(mes) - 1;
    if (idxMes < 0 || idxMes > 11) return isoStr;
    return `${Number(dia)} ${MESES_CORTOS_ES[idxMes]}, ${anio}`;
}