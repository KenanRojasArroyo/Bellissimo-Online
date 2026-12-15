import { montarMasterAdmin } from "./admin-layout.js";
montarMasterAdmin({ vistaActiva: "asistencias", basePath: "." });

import { db } from "../../js/firebase-config.js";
import { escaparHtml, requerirAdmin } from "./admin-guard.js";
import {
    collection,
    doc,
    getDocs,
    updateDoc,
    deleteDoc,
    query,
    where,
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const filtroEmpleado = document.getElementById("filtro-empleado");
const filtroDesde = document.getElementById("filtro-desde");
const filtroHasta = document.getElementById("filtro-hasta");
const formFiltros = document.getElementById("form-filtros-asistencia");
const btnLimpiar = document.getElementById("btn-limpiar");
const tbodyAsistencias = document.getElementById("tbody-asistencias");

const modalCorregir = document.getElementById("modal-corregir");
const formCorregir = document.getElementById("form-corregir");
const tituloCorregir = document.getElementById("titulo-corregir");
const subtituloCorregir = document.getElementById("subtitulo-corregir");
const btnCerrarCorregir = document.getElementById("btn-cerrar-corregir");

const modalConfirmarEliminar = document.getElementById("modal-confirmar-eliminar");
const textoConfirmarEliminar = document.getElementById("texto-confirmar-eliminar");
const btnConfirmarEliminar = document.getElementById("btn-confirmar-eliminar");
const btnCancelarEliminar = document.getElementById("btn-cancelar-eliminar");
const btnCerrarConfirmarEliminar = document.getElementById("btn-cerrar-confirmar-eliminar");

const modalError = document.getElementById("modal-error");
const textoEstado = document.getElementById("texto-estado");
const btnReintentar = document.getElementById("btn-reintentar");
const btnCerrarError = document.getElementById("btn-cerrar-error");

let adminActual = null;
let registrosActuales = [];
let registroEnEdicion = null;
let idRegistroPendienteEliminar = null;
let ultimaAccionFallida = null;

function ocultarAlerta() {
    modalError?.classList.add("d-none");
    ultimaAccionFallida = null;
}

function mostrarAlerta(texto, accionReintentar = null) {
    if (!modalError || !textoEstado) return;
    textoEstado.textContent = texto;
    ultimaAccionFallida = typeof accionReintentar === "function" ? accionReintentar : null;
    btnReintentar?.classList.toggle("d-none", !ultimaAccionFallida);
    modalError.classList.remove("d-none");
}

btnReintentar?.addEventListener("click", () => {
    const accion = ultimaAccionFallida;
    ocultarAlerta();
    if (accion) accion();
});

btnCerrarError?.addEventListener("click", ocultarAlerta);
modalError?.addEventListener("click", (e) => {
    if (e.target === modalError) ocultarAlerta();
});

function formatearBadgeHora(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") {
        return `<span class="badge-hora vacio">--:--</span>`;
    }
    const hora = timestamp.toDate().toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit"
    });
    return `<span class="badge-hora">${escaparHtml(hora)}</span>`;
}

function timestampAInputTime(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") return "";
    const d = timestamp.toDate();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
}

function inputTimeATimestamp(fechaStr, horaStr) {
    if (!fechaStr || !horaStr) return null;
    const [anio, mes, dia] = fechaStr.split("-").map(Number);
    const [horas, minutos] = horaStr.split(":").map(Number);
    if ([anio, mes, dia, horas, minutos].some(Number.isNaN)) return null;
    const fechaLocal = new Date(anio, mes - 1, dia, horas, minutos, 0, 0);
    return Timestamp.fromDate(fechaLocal);
}

async function cargarComboEmpleados() {
    try {
        const snap = await getDocs(collection(db, "empleados"));
        const opciones = [`<option value="">Todos los empleados</option>`];
        const menuItems = [
            `<li><button type="button" class="dropdown-item active" data-value="">Todos los empleados</button></li>`
        ];

        snap.forEach((docSnap) => {
            const emp = docSnap.data();
            const nombre = emp.nombre || emp.correo || docSnap.id;
            opciones.push(`<option value="${escaparHtml(docSnap.id)}">${escaparHtml(nombre)}</option>`);
            menuItems.push(
                `<li><button type="button" class="dropdown-item" data-value="${escaparHtml(docSnap.id)}">${escaparHtml(nombre)}</button></li>`
            );
        });

        if (filtroEmpleado) {
            filtroEmpleado.innerHTML = opciones.join("");
        }

        const menuEmpleados = document.getElementById("menu-empleados");
        if (menuEmpleados) {
            menuEmpleados.innerHTML = menuItems.join("");
        }
    } catch (error) {
        console.error("Error al cargar empleados para filtro:", error);
    }
}

// Modal de corrección
function abrirModalCorregir(registro) {
    registroEnEdicion = registro;
    if (tituloCorregir) {
        tituloCorregir.textContent = `Corregir asistencia — ${registro.nombre || "Empleado"}`;
    }
    if (subtituloCorregir) {
        subtituloCorregir.textContent = `Fecha: ${registro.fecha || ""}`;
    }

    const entradaEl = document.getElementById("hora-corregir-entrada");
    const descansoEl = document.getElementById("hora-corregir-descanso");
    const regresoEl = document.getElementById("hora-corregir-regreso");
    const salidaEl = document.getElementById("hora-corregir-salida");

    if (entradaEl) entradaEl.value = timestampAInputTime(registro.entrada_turno);
    if (descansoEl) descansoEl.value = timestampAInputTime(registro.salida_comida);
    if (regresoEl) regresoEl.value = timestampAInputTime(registro.regreso_comida);
    if (salidaEl) salidaEl.value = timestampAInputTime(registro.salida_turno);

    modalCorregir?.classList.remove("d-none");
}

function cerrarModalCorregir() {
    modalCorregir?.classList.add("d-none");
    registroEnEdicion = null;
}

btnCerrarCorregir?.addEventListener("click", cerrarModalCorregir);
modalCorregir?.addEventListener("click", (e) => {
    if (e.target === modalCorregir) cerrarModalCorregir();
});

formCorregir?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!registroEnEdicion || !registroEnEdicion.fecha) return;

    const fecha = registroEnEdicion.fecha;
    const datosActualizados = {
        entrada_turno: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-entrada")?.value),
        salida_comida: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-descanso")?.value),
        regreso_comida: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-regreso")?.value),
        salida_turno: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-salida")?.value),
        corregido_por: adminActual?.nombre || adminActual?.correo || "Administrador"
    };

    try {
        await updateDoc(doc(db, "asistencias", registroEnEdicion.id), datosActualizados);
        cerrarModalCorregir();
        await cargarAsistencias();
    } catch (error) {
        mostrarAlerta("No se pudo guardar la corrección.");
    }
});

// Modal propio para confirmar eliminacion
function abrirModalConfirmarEliminar(registro) {
    idRegistroPendienteEliminar = registro.id;

    if (textoConfirmarEliminar) {
        textoConfirmarEliminar.textContent = "Deseas eliminar esta asistencia";
    }

    modalConfirmarEliminar?.classList.remove("d-none");
}

function cerrarModalConfirmarEliminar() {
    modalConfirmarEliminar?.classList.add("d-none");
    idRegistroPendienteEliminar = null;
}

btnCancelarEliminar?.addEventListener("click", cerrarModalConfirmarEliminar);
btnCerrarConfirmarEliminar?.addEventListener("click", cerrarModalConfirmarEliminar);
modalConfirmarEliminar?.addEventListener("click", (e) => {
    if (e.target === modalConfirmarEliminar) cerrarModalConfirmarEliminar();
});

btnConfirmarEliminar?.addEventListener("click", async () => {
    if (!idRegistroPendienteEliminar) return;

    const idAeliminar = idRegistroPendienteEliminar;
    btnConfirmarEliminar.disabled = true;
    btnConfirmarEliminar.textContent = "Eliminando...";

    try {
        await deleteDoc(doc(db, "asistencias", idAeliminar));
        cerrarModalConfirmarEliminar();
        await cargarAsistencias();
    } catch (error) {
        cerrarModalConfirmarEliminar();
        mostrarAlerta("No se pudo eliminar el registro.");
    } finally {
        btnConfirmarEliminar.disabled = false;
        btnConfirmarEliminar.textContent = "Eliminar";
    }
});

function renderizarAsistencias(lista) {
    if (!tbodyAsistencias) return;

    if (!lista.length) {
        tbodyAsistencias.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted py-4">
                    No se encontraron registros con los filtros seleccionados.
                </td>
            </tr>
        `;
        return;
    }

    tbodyAsistencias.innerHTML = lista.map((reg) => `
        <tr>
            <td>${escaparHtml(reg.fecha || "")}</td>
            <td class="fw-bold">${escaparHtml(reg.nombre || "Sin nombre")}</td>
            <td class="text-center">${formatearBadgeHora(reg.entrada_turno)}</td>
            <td class="text-center">${formatearBadgeHora(reg.salida_comida)}</td>
            <td class="text-center">${formatearBadgeHora(reg.regreso_comida)}</td>
            <td class="text-center">${formatearBadgeHora(reg.salida_turno)}</td>
            <td>${escaparHtml(reg.corregido_por || "-")}</td>
            <td class="text-center">
                <div class="d-inline-flex justify-content-center gap-1">
                    <button type="button" class="btn btn-sm btn-admin-sec btn-corregir-asist" data-id="${escaparHtml(reg.id)}">
                        Corregir
                    </button>
                    <button type="button" class="btn btn-sm btn-admin-peligro btn-eliminar-asist" data-id="${escaparHtml(reg.id)}">
                        Eliminar
                    </button>
                </div>
            </td>
        </tr>
    `).join("");

    tbodyAsistencias.querySelectorAll(".btn-corregir-asist").forEach((btn) => {
        btn.addEventListener("click", () => {
            const reg = registrosActuales.find((item) => item.id === btn.dataset.id);
            if (reg) abrirModalCorregir(reg);
        });
    });

    tbodyAsistencias.querySelectorAll(".btn-eliminar-asist").forEach((btn) => {
        btn.addEventListener("click", () => {
            const reg = registrosActuales.find((item) => item.id === btn.dataset.id);
            if (reg) abrirModalConfirmarEliminar(reg);
        });
    });
}

async function cargarAsistencias() {
    if (!tbodyAsistencias) return;

    tbodyAsistencias.innerHTML = `
        <tr>
            <td colspan="8" class="text-center text-muted py-4">Cargando asistencias...</td>
        </tr>
    `;

    try {
        const uidSeleccionado = filtroEmpleado?.value || "";
        const desde = filtroDesde?.value || "";
        const hasta = filtroHasta?.value || "";

        if (desde && hasta && desde > hasta) {
            tbodyAsistencias.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center text-muted py-4">
                        La fecha "Desde" no puede ser mayor que "Hasta".
                    </td>
                </tr>
            `;
            return;
        }

        const constraints = [];
        if (uidSeleccionado) constraints.push(where("uid", "==", uidSeleccionado));
        if (desde) constraints.push(where("fecha", ">=", desde));
        if (hasta) constraints.push(where("fecha", "<=", hasta));

        const q = constraints.length
            ? query(collection(db, "asistencias"), ...constraints)
            : collection(db, "asistencias");

        const snapshot = await getDocs(q);
        const resultados = [];

        snapshot.forEach((docSnap) => {
            resultados.push({ id: docSnap.id, ...docSnap.data() });
        });

        resultados.sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
        registrosActuales = resultados;
        renderizarAsistencias(registrosActuales);
    } catch (error) {
        console.error("Error al cargar asistencias:", error);
        tbodyAsistencias.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted py-4">Error al cargar asistencias.</td>
            </tr>
        `;
        mostrarAlerta("No se pudieron cargar las asistencias.", () => cargarAsistencias());
    }
}

// Filtrado automático al cambiar empleado o fechas
formFiltros?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await cargarAsistencias();
});

filtroEmpleado?.addEventListener("change", async () => {
    await cargarAsistencias();
});

filtroDesde?.addEventListener("change", async () => {
    await cargarAsistencias();
});

filtroHasta?.addEventListener("change", async () => {
    await cargarAsistencias();
});

document.getElementById("menu-empleados")?.addEventListener("click", async (e) => {
    const item = e.target.closest("[data-value]");
    if (!item || !filtroEmpleado) return;
    filtroEmpleado.value = item.dataset.value || "";
    const textoEmpleadoSel = document.getElementById("texto-empleado-seleccionado");
    if (textoEmpleadoSel) {
        textoEmpleadoSel.textContent = item.textContent.trim() || "Todos los empleados";
    }
    document.querySelectorAll("#menu-empleados .dropdown-item").forEach((el) => {
        el.classList.toggle("active", (el.dataset.value || "") === filtroEmpleado.value);
    });
    await cargarAsistencias();
});

document.querySelectorAll(".fecha-picker-dropdown").forEach((picker) => {
    picker.addEventListener("click", () => {
        setTimeout(async () => {
            await cargarAsistencias();
        }, 0);
    });
});

// Limpiar filtros y recargar automáticamente
btnLimpiar?.addEventListener("click", async () => {
    if (filtroEmpleado) filtroEmpleado.value = "";
    if (filtroDesde) filtroDesde.value = "";
    if (filtroHasta) filtroHasta.value = "";

    const textoEmpleadoSel = document.getElementById("texto-empleado-seleccionado");
    if (textoEmpleadoSel) {
        textoEmpleadoSel.textContent = "Todos los empleados";
    }
    document.querySelectorAll("#menu-empleados .dropdown-item").forEach((item) => {
        item.classList.toggle("active", (item.dataset.value || "") === "");
    });

    document.querySelectorAll(".fecha-picker-dropdown").forEach((picker) => {
        const targetId = picker.dataset.pickerTarget;
        const textoFecha = picker.querySelector(".texto-fecha-picker");
        if (textoFecha && (targetId === "filtro-desde" || targetId === "filtro-hasta")) {
            textoFecha.textContent = "dd/mm/aaaa";
        }
    });

    await cargarAsistencias();
});

requerirAdmin(async (admin) => {
    adminActual = admin;
    await cargarComboEmpleados();
    await cargarAsistencias();
});