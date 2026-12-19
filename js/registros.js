import { auth, db } from "./firebase-config.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { montarHeader, montarFooter } from "./layout.js";

montarHeader({
    contenedorId: "master-header",
    basePath: ".",
    nombreId: "saludo-empleado",
    mostrarNav: false
});
montarFooter({ contenedorId: "master-footer", basePath: "." });

const btnRegistrar = document.getElementById("btn-registrar");
const modalError = document.getElementById("modal-error");
const textoEstado = document.getElementById("texto-estado");
const btnReintentar = document.getElementById("btn-reintentar");
const btnCerrarError = document.getElementById("btn-cerrar-error");
const linkAdmin = document.getElementById("link-admin");

// Coordenadas de Bellissimo Floreria
const UBICACION_FLORERIA = {
    lat: 31.8236426400691,
    lng: -116.6024257632151
};
const RADIO_PERMITIDO_METROS = 60;

const PASOS = [
    { campo: "entrada_turno", texto: "Registrar Entrada", color: "btn-registrar-color" },
    { campo: "salida_comida", texto: "Registrar Descanso", color: "btn-registrar-color" },
    { campo: "regreso_comida", texto: "Registrar Regreso", color: "btn-registrar-color" },
    { campo: "salida_turno", texto: "Registrar Salida", color: "btn-registrar-color" }
];

let usuarioActual = null;
let datosEmpleado = null;
let pasoSiguiente = null;
let ultimaAccionFallida = null;

function formatearHoraCorta(fecha = new Date()) {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    const horas24 = d.getHours();
    const periodo = horas24 >= 12 ? "pm" : "am";
    const horas12 = String(horas24 % 12 || 12).padStart(2, "0");
    const minutos = String(d.getMinutes()).padStart(2, "0");
    return `${horas12}:${minutos} ${periodo}`;
}

// Reloj en vivo
function actualizarRelojVivo() {
    const reloj = document.getElementById("reloj-vivo");
    if (reloj) {
        reloj.textContent = formatearHoraCorta(new Date());
    }
}
actualizarRelojVivo();
setInterval(actualizarRelojVivo, 1000);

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
        el.className = "badge badge-registro-pendiente";
    } else {
        const hora = formatearHoraCorta(timestamp.toDate());
        el.textContent = hora;
        el.className = "badge badge-registro-ok";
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

// Obtener ubicacion actual con respaldo para laptops sin GPS
function obtenerUbicacionActual() {
    const pedirPosicion = (altaPrecision, tiempoLimite) => {
        return new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(
                (posicion) => {
                    resolve({
                        lat: posicion.coords.latitude,
                        lng: posicion.coords.longitude,
                        precision: posicion.coords.accuracy
                    });
                },
                (error) => reject(error),
                {
                    enableHighAccuracy: altaPrecision,
                    timeout: tiempoLimite,
                    maximumAge: 15000
                }
            );
        });
    };

    return new Promise(async (resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Tu navegador no soporta geolocalización."));
            return;
        }

        try {
            const pos = await pedirPosicion(true, 8000);
            resolve(pos);
        } catch (error) {
            if (error.code === error.PERMISSION_DENIED) {
                reject(new Error("Debes permitir el acceso a tu ubicación para registrar asistencia."));
                return;
            }

            try {
                const posRed = await pedirPosicion(false, 10000);
                resolve(posRed);
            } catch (errorRed) {
                if (errorRed.code === errorRed.PERMISSION_DENIED) {
                    reject(new Error("Debes permitir el acceso a tu ubicación para registrar asistencia."));
                } else if (errorRed.code === errorRed.POSITION_UNAVAILABLE) {
                    reject(new Error("No se pudo detectar tu ubicación. Activa el GPS del teléfono."));
                } else {
                    reject(new Error("Tiempo agotado al obtener ubicación."));
                }
            }
        }
    });
}

function ocultarAlerta() {
    modalError.classList.add("d-none");
    ultimaAccionFallida = null;
}

function mostrarAlerta(texto, tipo = "danger", accionReintentar = null) {
    textoEstado.textContent = texto;
    ultimaAccionFallida = typeof accionReintentar === "function" ? accionReintentar : null;

    if (ultimaAccionFallida) {
        btnReintentar.classList.remove("d-none");
    } else {
        btnReintentar.classList.add("d-none");
    }

    modalError.classList.remove("d-none");
}

// Boton Reintentar: cierra el modal y repite exactamente la accion que fallo
btnReintentar.addEventListener("click", () => {
    const accion = ultimaAccionFallida;
    ocultarAlerta();
    if (accion) {
        accion();
    }
});

// Cerrar con la "X" o tocando fuera de la tarjeta
btnCerrarError.addEventListener("click", ocultarAlerta);
modalError.addEventListener("click", (e) => {
    if (e.target === modalError) {
        ocultarAlerta();
    }
});

// Cerrar sesion y volver al login
document.getElementById("btn-logout").addEventListener("click", async () => {
    await signOut(auth);
    window.location.replace("index.html");
});

// Proteger ruta: si no hay sesion, regresar al login
onAuthStateChanged(auth, async (user) => {
    if (user) {
        usuarioActual = user;
        await cargarDatosYEstadoDelDia();
    } else {
        window.location.replace("index.html");
    }
});

// Cargar perfil y registros del dia
async function cargarDatosYEstadoDelDia() {
    try {
        const fechaHoy = obtenerFechaHoy();
        document.getElementById("fecha-actual").textContent = obtenerFechaVisual();

        const empRef = doc(db, "empleados", usuarioActual.uid);
        const empSnap = await getDoc(empRef);

        if (!empSnap.exists()) {
            datosEmpleado = {
                nombre: usuarioActual.displayName || usuarioActual.email,
                correo: usuarioActual.email.toLowerCase(),
                puesto: "Por asignar",
                rol: "empleado",
                activo: true
            };
            await setDoc(empRef, datosEmpleado);
        } else {
            datosEmpleado = empSnap.data();
        }

        document.getElementById("saludo-empleado").textContent = obtenerPrimerNombre(datosEmpleado.nombre);

        if (datosEmpleado.rol === "admin") {
            linkAdmin.classList.remove("d-none");
        }

        const docId = `${usuarioActual.uid}_${fechaHoy}`;
        const asistSnap = await getDoc(doc(db, "asistencias", docId));
        const registro = asistSnap.exists() ? asistSnap.data() : {};

        pintarBadgeHora("hora-1", registro.entrada_turno);
        pintarBadgeHora("hora-2", registro.salida_comida);
        pintarBadgeHora("hora-3", registro.regreso_comida);
        pintarBadgeHora("hora-4", registro.salida_turno);

        pasoSiguiente = PASOS.find(p => !registro[p.campo]) || null;

        btnRegistrar.className = "btn btn-lg w-100 py-3 fw-bold shadow-sm mt-2 mb-2";
        if (pasoSiguiente) {
            btnRegistrar.disabled = false;
            btnRegistrar.textContent = pasoSiguiente.texto;
            btnRegistrar.classList.add(pasoSiguiente.color);
        } else {
            btnRegistrar.disabled = true;
            btnRegistrar.textContent = "Jornada completada";
            btnRegistrar.classList.add("btn-secondary");
        }
    } catch (error) {
        console.error("Error al cargar datos del turno:", error);
    }
}

// Registrar checada validando ubicacion
async function ejecutarRegistroChecada() {
    if (!pasoSiguiente || !usuarioActual) return;
    btnRegistrar.disabled = true;
    btnRegistrar.innerHTML = `Verificando ubicación <span class="dots-loader"><span></span><span></span><span></span></span>`;
    ocultarAlerta();

    try {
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
                "danger",
                () => ejecutarRegistroChecada()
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

        await cargarDatosYEstadoDelDia();
    } catch (error) {
        mostrarAlerta(
            error.message,
            "danger",
            () => ejecutarRegistroChecada()
        );
        btnRegistrar.disabled = false;
        btnRegistrar.textContent = pasoSiguiente.texto;
    }
}

btnRegistrar.addEventListener("click", ejecutarRegistroChecada);

function obtenerPrimerNombre(nombreCompleto = "") {
    const limpio = nombreCompleto.trim();
    if (!limpio) return "Usuario";
    return limpio.split(/\s+/)[0];
}

const MESES_CORTOS_ES = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic"
];

function obtenerFechaVisual(fecha = new Date()) {
    const dia = fecha.getDate();
    const mes = MESES_CORTOS_ES[fecha.getMonth()];
    const anio = fecha.getFullYear();
    return `${dia} ${mes}, ${anio}`;
}