import { montarMasterAdmin } from "./admin-layout.js";
montarMasterAdmin({ vistaActiva: "asistencias", basePath: "." });

import { db } from "../../js/firebase-config.js";
import { escaparHtml, formatearHora, formatearFechaCorta, requerirAdmin } from "./admin-guard.js";
import { inicializarComboCustom, sincronizarCombo } from "./combo-custom.js";
import { inicializarFechaCustom, sincronizarFecha } from "./fecha-custom.js";
import {
    collection,
    doc,
    getDocs,
    updateDoc,
    deleteDoc,
    deleteField,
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
const btnCancelarCorregir = document.getElementById("btn-cancelar-corregir");

const modalConfirmarEliminar = document.getElementById("modal-confirmar-eliminar");
const tituloConfirmarEliminar = document.getElementById("titulo-confirmar-eliminar");
const textoConfirmarEliminar = document.getElementById("texto-confirmar-eliminar");
const btnConfirmarEliminar = document.getElementById("btn-confirmar-eliminar");
const btnCancelarEliminar = document.getElementById("btn-cancelar-eliminar");
const btnCerrarConfirmarEliminar = document.getElementById("btn-cerrar-confirmar-eliminar");

const modalError = document.getElementById("modal-error");
const textoEstado = document.getElementById("texto-estado");
const btnReintentar = document.getElementById("btn-reintentar");
const btnCerrarError = document.getElementById("btn-cerrar-error");

const paginacionWrap = document.getElementById("paginacion-asistencias");
const controlesPaginacion = document.getElementById("controles-paginacion");
const selectorRegistrosPorPagina = document.getElementById("registros-por-pagina");

let paginaActual = 1;
let registrosPorPagina = 6;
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
    const hora = formatearHora(timestamp.toDate());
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
    if (!fechaStr || !horaStr) return deleteField();
    const [anio, mes, dia] = fechaStr.split("-").map(Number);
    const [horas, minutos] = horaStr.split(":").map(Number);
    if ([anio, mes, dia, horas, minutos].some(Number.isNaN)) return deleteField();
    const fechaLocal = new Date(anio, mes - 1, dia, horas, minutos, 0, 0);
    return Timestamp.fromDate(fechaLocal);
}

async function cargarComboEmpleados() {
    try {
        const snap = await getDocs(collection(db, "empleados"));
        const empleados = [];

        snap.forEach((docSnap) => {
            const emp = docSnap.data();
            empleados.push({
                id: docSnap.id,
                nombre: emp.nombre || emp.correo || docSnap.id
            });
        });

        empleados.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        const opciones = [`<option value="">Todos los empleados</option>`];
        empleados.forEach((emp) => {
            opciones.push(`<option value="${escaparHtml(emp.id)}">${escaparHtml(emp.nombre)}</option>`);
        });

        if (filtroEmpleado) {
            filtroEmpleado.innerHTML = opciones.join("");
        }
    } catch (error) {
        console.error("Error al cargar empleados para filtro:", error);
    }
}

// Modal de correccion
function abrirModalCorregir(registro) {
    registroEnEdicion = registro;
    if (tituloCorregir) {
        tituloCorregir.textContent = `Corregir asistencia de ${registro.nombre || "empleado"}`;
    }
    if (subtituloCorregir) {
        subtituloCorregir.textContent = formatearFechaCorta(registro.fecha);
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
btnCancelarCorregir?.addEventListener("click", cerrarModalCorregir);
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

    if (tituloConfirmarEliminar) {
        tituloConfirmarEliminar.textContent = `Eliminar asistencia de ${registro.nombre || "empleado"}`;
    }
    if (textoConfirmarEliminar) {
        textoConfirmarEliminar.textContent = formatearFechaCorta(registro.fecha);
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

// Paginacion
function obtenerRangoPaginas(actual, total) {
    if (total <= 7) {
        return Array.from({ length: total }, (_, i) => i + 1);
    }
    const paginas = [1];
    if (actual > 3) paginas.push("...");

    const inicio = Math.max(2, actual - 1);
    const fin = Math.min(total - 1, actual + 1);
    for (let i = inicio; i <= fin; i++) paginas.push(i);

    if (actual < total - 2) paginas.push("...");
    paginas.push(total);
    return paginas;
}

function renderizarPaginacion(totalRegistros) {
    if (!paginacionWrap || !controlesPaginacion) return;

    const totalPaginas = Math.max(1, Math.ceil(totalRegistros / registrosPorPagina));
    if (totalRegistros === 0) {
        paginacionWrap.classList.add("d-none");
        return;
    }

    paginacionWrap.classList.remove("d-none");
    if (paginaActual > totalPaginas) paginaActual = totalPaginas;

    const paginas = obtenerRangoPaginas(paginaActual, totalPaginas);

    controlesPaginacion.innerHTML = `
        <li>
            <button type="button" class="page-btn nav-arrow" data-pagina="${paginaActual - 1}"
                    aria-label="Anterior" ${paginaActual === 1 ? "disabled" : ""}>
                <i class="bi bi-chevron-left"></i>
            </button>
        </li>
        ${paginas.map((p) => {
            if (p === "...") {
                return `<li><span class="page-ellipsis" aria-hidden="true">…</span></li>`;
            }
            const esActiva = p === paginaActual;
            return `
                <li>
                    <button type="button" class="page-btn ${esActiva ? "active" : ""}"
                            data-pagina="${p}" ${esActiva ? 'aria-current="page"' : ""}>
                        ${p}
                    </button>
                </li>
            `;
        }).join("")}
        <li>
            <button type="button" class="page-btn nav-arrow" data-pagina="${paginaActual + 1}"
                    aria-label="Siguiente" ${paginaActual === totalPaginas ? "disabled" : ""}>
                <i class="bi bi-chevron-right"></i>
            </button>
        </li>
    `;
}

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
        renderizarPaginacion(0);
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(lista.length / registrosPorPagina));
    if (paginaActual > totalPaginas) paginaActual = totalPaginas;

    const inicio = (paginaActual - 1) * registrosPorPagina;
    const paginaLista = lista.slice(inicio, inicio + registrosPorPagina);

    tbodyAsistencias.innerHTML = paginaLista.map((reg) => `
        <tr>
            <td>${escaparHtml(formatearFechaCorta(reg.fecha))}</td>
            <td class="fw-bold">${escaparHtml(reg.nombre || "Sin nombre")}</td>
            <td class="text-center">${formatearBadgeHora(reg.entrada_turno)}</td>
            <td class="text-center">${formatearBadgeHora(reg.salida_comida)}</td>
            <td class="text-center">${formatearBadgeHora(reg.regreso_comida)}</td>
            <td class="text-center">${formatearBadgeHora(reg.salida_turno)}</td>
            <td>${escaparHtml(reg.corregido_por || "-")}</td>
            <td class="text-center">
                <div class="d-inline-flex justify-content-center gap-1">
                    <button type="button"
                            class="btn-accion-icono btn-corregir-asist"
                            data-id="${escaparHtml(reg.id)}"
                            title="Corregir"
                            aria-label="Corregir">
                        <i class="bi bi-pencil"></i>
                    </button>
                    <button type="button"
                            class="btn-accion-icono peligro btn-eliminar-asist"
                            data-id="${escaparHtml(reg.id)}"
                            title="Eliminar"
                            aria-label="Eliminar">
                        <i class="bi bi-trash3"></i>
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

    renderizarPaginacion(lista.length);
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
            renderizarPaginacion(0);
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
        renderizarPaginacion(0);
        mostrarAlerta("No se pudieron cargar las asistencias.", () => cargarAsistencias());
    }
}

// Filtrado automatico al cambiar empleado o fechas
formFiltros?.addEventListener("submit", async (e) => {
    e.preventDefault();
    paginaActual = 1;
    await cargarAsistencias();
});

filtroEmpleado?.addEventListener("change", async () => {
    paginaActual = 1;
    await cargarAsistencias();
});

filtroDesde?.addEventListener("change", async () => {
    paginaActual = 1;
    await cargarAsistencias();
});

filtroHasta?.addEventListener("change", async () => {
    paginaActual = 1;
    await cargarAsistencias();
});

// Limpiar filtros y recargar automaticamente
btnLimpiar?.addEventListener("click", async () => {
    if (filtroEmpleado) {
        filtroEmpleado.value = "";
        sincronizarCombo(filtroEmpleado);
    }
    if (filtroDesde) {
        filtroDesde.value = "";
        sincronizarFecha(filtroDesde);
    }
    if (filtroHasta) {
        filtroHasta.value = "";
        sincronizarFecha(filtroHasta);
    }

    paginaActual = 1;
    await cargarAsistencias();
});

// Eventos de paginacion
controlesPaginacion?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-pagina]");
    if (!btn || btn.disabled) return;

    const nuevaPagina = Number(btn.dataset.pagina);
    const totalPaginas = Math.max(1, Math.ceil(registrosActuales.length / registrosPorPagina));
    if (nuevaPagina < 1 || nuevaPagina > totalPaginas || nuevaPagina === paginaActual) return;

    paginaActual = nuevaPagina;
    renderizarAsistencias(registrosActuales);
});

inicializarComboCustom(filtroEmpleado);
inicializarFechaCustom(filtroDesde);
inicializarFechaCustom(filtroHasta);

requerirAdmin(async (admin) => {
    adminActual = admin;
    await cargarComboEmpleados();
    await cargarAsistencias();
});

// Cambiar cantidad de registros por pagina
selectorRegistrosPorPagina?.addEventListener("change", () => {
    const cantidadSeleccionada = Number(selectorRegistrosPorPagina.value);

    if (![6, 10, 15, 20, 50].includes(cantidadSeleccionada)) return;

    registrosPorPagina = cantidadSeleccionada;
    paginaActual = 1;

    renderizarAsistencias(registrosActuales);
});

if (selectorRegistrosPorPagina) {
    selectorRegistrosPorPagina.value = String(registrosPorPagina);
}