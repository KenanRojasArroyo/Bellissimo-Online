import { auth, db } from "./firebase-config.js";
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const seccionLogin = document.getElementById("seccion-login");
const seccionChecador = document.getElementById("seccion-checador");
const loginError = document.getElementById("login-error");
const btnGoogle = document.getElementById("btn-google");
const btnRegistrar = document.getElementById("btn-registrar");
const mensajeEstado = document.getElementById("mensaje-estado");
const linkAdmin = document.getElementById("link-admin");

const provider = new GoogleAuthProvider();

// Coordenadas de Bellissimo Floreria (reemplaza con tus coordenadas exactas)
const UBICACION_FLORERIA = {
    lat: 31.8236426400691,
    lng: -116.6024257632151
};
const RADIO_PERMITIDO_METROS = 60;

const PASOS = [
    { campo: "entrada_turno", texto: "Registrar Entrada", color: "btn-bellissimo-rosa", confirmacion: "Entrada al turno registrada" },
    { campo: "salida_comida", texto: "Registrar Descanso", color: "btn-bellissimo-rosa", confirmacion: "Salida a descanso registrada" },
    { campo: "regreso_comida", texto: "Registrar Regreso", color: "btn-bellissimo-rosa", confirmacion: "Regreso de descanso registrado" },
    { campo: "salida_turno", texto: "Registrar Salida", color: "btn-bellissimo-rosa", confirmacion: "Salida del turno registrada" }
];

let usuarioActual = null;
let datosEmpleado = null;
let pasoSiguiente = null;
let temporizadorMensaje = null;

// Reloj en vivo
setInterval(() => {
    const reloj = document.getElementById("reloj-vivo");
    if (reloj) {
        reloj.textContent = new Date().toLocaleTimeString("es-MX", {
            hour: "2-digit", minute: "2-digit", second: "2-digit"
        });
    }
}, 1000);

function obtenerFechaHoy() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const dia = String(hoy.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function pintarBadgeHora(elementoId, timestamp) {
    const el = document.getElementById(elementoId);
    if (!timestamp) {
        el.textContent = "Pendiente";
        el.className = "badge bg-light text-secondary border";
    } else {
        const hora = timestamp.toDate().toLocaleTimeString("es-MX", {
            hour: "2-digit", minute: "2-digit", second: "2-digit"
        });
        el.textContent = hora;
        el.className = "badge bg-success text-white";
    }
}

// Calcular distancia en metros entre dos coordenadas GPS
function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
    const radioTierra = 6371000;
    const toRad = (grados) => (grados * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return radioTierra * c;
}

// Obtener ubicacion actual del dispositivo
function obtenerUbicacionActual() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Tu navegador no soporta geolocalización."));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (posicion) => {
                resolve({
                    lat: posicion.coords.latitude,
                    lng: posicion.coords.longitude,
                    precision: posicion.coords.accuracy
                });
            },
            (error) => {
                if (error.code === error.PERMISSION_DENIED) {
                    reject(new Error("Debes permitir el acceso a tu ubicación para registrar asistencia."));
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    reject(new Error("No se pudo detectar tu ubicación. Activa el GPS del teléfono."));
                } else {
                    reject(new Error("Tiempo agotado al obtener ubicación. Intenta de nuevo."));
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    });
}

function mostrarAlerta(texto, tipo = "success") {
    mensajeEstado.textContent = texto;
    mensajeEstado.className = `alert alert-${tipo} py-2 small mt-2 mb-0`;
    mensajeEstado.classList.remove("d-none");

    clearTimeout(temporizadorMensaje);
    temporizadorMensaje = setTimeout(() => {
        mensajeEstado.classList.add("d-none");
    }, 6000);
}

// Iniciar sesion con Google
btnGoogle.addEventListener("click", async () => {
    loginError.classList.add("d-none");
    try {
        await signInWithPopup(auth, provider);
    } catch (error) {
        loginError.textContent = "Error al iniciar sesión: " + error.message;
        loginError.classList.remove("d-none");
    }
});

// Cerrar sesion
document.getElementById("btn-logout").addEventListener("click", () => signOut(auth));

// Control de estado de autenticacion
onAuthStateChanged(auth, async (user) => {
    if (user) {
        usuarioActual = user;
        seccionLogin.classList.add("d-none");
        seccionChecador.classList.remove("d-none");
        await cargarDatosYEstadoDelDia();
    } else {
        usuarioActual = null;
        seccionChecador.classList.add("d-none");
        seccionLogin.classList.remove("d-none");
        mensajeEstado.classList.add("d-none");
        linkAdmin.classList.add("d-none");
    }
});

// Cargar perfil y registros del dia
async function cargarDatosYEstadoDelDia() {
    const fechaHoy = obtenerFechaHoy();
    document.getElementById("fecha-actual").textContent = `Fecha: ${fechaHoy}`;

    const empRef = doc(db, "empleados", usuarioActual.uid);
    const empSnap = await getDoc(empRef);

    if (!empSnap.exists()) {
        datosEmpleado = {
            nombre: usuarioActual.displayName || usuarioActual.email,
            correo: usuarioActual.email,
            puesto: "Por asignar",
            rol: "empleado",
            activo: true
        };
        await setDoc(empRef, datosEmpleado);
    } else {
        datosEmpleado = empSnap.data();
    }

    document.getElementById("saludo-empleado").textContent = `Hola, ${datosEmpleado.nombre}`;

    // Mostrar boton de admin si corresponde
    if (datosEmpleado.rol === "admin") {
        linkAdmin.classList.remove("d-none");
    }

    // Leer documento de asistencia de hoy
    const docId = `${usuarioActual.uid}_${fechaHoy}`;
    const asistSnap = await getDoc(doc(db, "asistencias", docId));
    const registro = asistSnap.exists() ? asistSnap.data() : {};

    pintarBadgeHora("hora-1", registro.entrada_turno);
    pintarBadgeHora("hora-2", registro.salida_comida);
    pintarBadgeHora("hora-3", registro.regreso_comida);
    pintarBadgeHora("hora-4", registro.salida_turno);

    pasoSiguiente = PASOS.find(p => !registro[p.campo]) || null;

    btnRegistrar.className = "btn btn-lg w-100 py-3 fw-bold shadow-sm mb-2";
    if (pasoSiguiente) {
        btnRegistrar.disabled = false;
        btnRegistrar.textContent = pasoSiguiente.texto;
        btnRegistrar.classList.add(pasoSiguiente.color);
    } else {
        btnRegistrar.disabled = true;
        btnRegistrar.textContent = "Jornada completada";
        btnRegistrar.classList.add("btn-secondary");
    }
}

// Registrar checada validando ubicacion
btnRegistrar.addEventListener("click", async () => {
    if (!pasoSiguiente || !usuarioActual) return;
    btnRegistrar.disabled = true;
    btnRegistrar.textContent = "Verificando ubicación...";

    try {
        // Validar coordenadas GPS antes de guardar
        const ubicacion = await obtenerUbicacionActual();
        const distancia = Math.round(
            calcularDistanciaMetros(
                ubicacion.lat,
                ubicacion.lng,
                UBICACION_FLORERIA.lat,
                UBICACION_FLORERIA.lng
            )
        );

        if (distancia > RADIO_PERMITIDO_METROS) {
            mostrarAlerta(
                `Estás fuera de la florería (${distancia} m de distancia). Acércate al local para checar.`,
                "danger"
            );
            btnRegistrar.disabled = false;
            btnRegistrar.textContent = pasoSiguiente.texto;
            return;
        }

        const fechaHoy = obtenerFechaHoy();
        const docId = `${usuarioActual.uid}_${fechaHoy}`;
        const docRef = doc(db, "asistencias", docId);

        const snap = await getDoc(docRef);
        if (!snap.exists()) {
            await setDoc(docRef, {
                uid: usuarioActual.uid,
                nombre: datosEmpleado.nombre,
                fecha: fechaHoy,
                [pasoSiguiente.campo]: serverTimestamp()
            });
        } else {
            await updateDoc(docRef, {
                [pasoSiguiente.campo]: serverTimestamp()
            });
        }

        const horaActual = new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
        mostrarAlerta(`${pasoSiguiente.confirmacion} a las ${horaActual}`, "success");

        await cargarDatosYEstadoDelDia();
    } catch (error) {
        mostrarAlerta(error.message, "danger");
        btnRegistrar.disabled = false;
        btnRegistrar.textContent = pasoSiguiente.texto;
    }
});