import { montarMasterAdmin } from "./admin-layout.js";
montarMasterAdmin({ vistaActiva: "ausencias", basePath: "." });

import { db } from "../../js/firebase-config.js";
import { escaparHtml, obtenerFechaHoy, requerirAdmin } from "./admin-guard.js";
import { inicializarComboCustom, sincronizarCombo } from "./combo-custom.js";
import { inicializarFechaCustom, sincronizarFecha } from "./fecha-custom.js";
import {
    collection,
    doc,
    getDocs,
    setDoc,
    deleteDoc,
    query,
    where,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const TIPOS_AUSENCIA = {
    falta: { etiqueta: "Falta", clase: "badge-tipo-falta", justificadaDefault: false },
    permiso: { etiqueta: "Permiso", clase: "badge-tipo-permiso", justificadaDefault: true },
    incapacidad: { etiqueta: "Incapacidad", clase: "badge-tipo-incapacidad", justificadaDefault: true },
    vacaciones: { etiqueta: "Vacaciones", clase: "badge-tipo-vacaciones", justificadaDefault: true },
    descanso: { etiqueta: "Día de descanso", clase: "badge-tipo-descanso", justificadaDefault: true }
};

const MAX_DIAS_RANGO = 31;

const fechaConsultaDia = document.getElementById("fecha-consulta-dia");
const tbodySinRegistro = document.getElementById("tbody-sin-registro");
const tbodyAusencias = document.getElementById("tbody-ausencias");

const kpiSinRegistro = document.getElementById("kpi-sin-registro");
const kpiRegistradas = document.getElementById("kpi-registradas");
const kpiJustificadas = document.getElementById("kpi-justificadas");

const formFiltros = document.getElementById("form-filtros-ausencias");
const filtroEmpleado = document.getElementById("filtro-empleado");
const filtroTipo = document.getElementById("filtro-tipo");
const filtroDesde = document.getElementById("filtro-desde");
const filtroHasta = document.getElementById("filtro-hasta");
const btnLimpiar = document.getElementById("btn-limpiar");
const btnNuevaAusencia = document.getElementById("btn-nueva-ausencia");

const modalAusencia = document.getElementById("modal-ausencia");
const formAusencia = document.getElementById("form-ausencia");
const tituloModalAusencia = document.getElementById("titulo-modal-ausencia");
const subtituloModalAusencia = document.getElementById("subtitulo-modal-ausencia");
const btnCerrarModalAusencia = document.getElementById("btn-cerrar-modal-ausencia");
const btnGuardarAusencia = document.getElementById("btn-guardar-ausencia");

const selectAusenciaEmpleado = document.getElementById("ausencia-empleado");
const inputAusenciaFecha = document.getElementById("ausencia-fecha");
const inputAusenciaFechaFin = document.getElementById("ausencia-fecha-fin");
const grupoFechaInicio = document.getElementById("grupo-fecha-inicio");
const grupoFechaFin = document.getElementById("grupo-fecha-fin");
const selectAusenciaTipo = document.getElementById("ausencia-tipo");
const checkAusenciaJustificada = document.getElementById("ausencia-justificada");
const inputAusenciaMotivo = document.getElementById("ausencia-motivo");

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
let empleadosCache = [];
let ausenciasActuales = [];
let ausenciaEnEdicion = null;
let idAusenciaPendienteEliminar = null;
let ultimaAccionFallida = null;

function ocultarAlerta() {
    modalError?.classList.add("d-none");
    ultimaAccionFallida = null;
}

function mostrarAlerta(texto, accionReintentar = null, tipo = "error") {
    if (!modalError || !textoEstado) return;
    const esOk = tipo === "ok";
    const sheet = modalError.querySelector(".error-sheet");
    const icon = modalError.querySelector(".modal-icono-moderno i");
    if (icon) {
        icon.className = esOk ? "bi bi-check-circle" : "bi bi-exclamation-circle";
    }
    sheet?.classList.toggle("aviso-ok", esOk);
    if (icon) icon.textContent = esOk ? "\u2713" : "!";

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

function generarRangoFechasIso(inicioIso, finIso) {
    const [a1, m1, d1] = inicioIso.split("-").map(Number);
    const [a2, m2, d2] = finIso.split("-").map(Number);
    const inicio = new Date(a1, m1 - 1, d1);
    const fin = new Date(a2, m2 - 1, d2);

    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || inicio > fin) {
        return null;
    }

    const fechas = [];
    const cursor = new Date(inicio);
    while (cursor <= fin) {
        const anio = cursor.getFullYear();
        const mes = String(cursor.getMonth() + 1).padStart(2, "0");
        const dia = String(cursor.getDate()).padStart(2, "0");
        fechas.push(`${anio}-${mes}-${dia}`);
        if (fechas.length > MAX_DIAS_RANGO) return null;
        cursor.setDate(cursor.getDate() + 1);
    }
    return fechas;
}

function renderBadgeTipo(tipo) {
    const info = TIPOS_AUSENCIA[tipo] || { etiqueta: tipo || "Otro", clase: "badge-tipo-descanso" };
    return `<span class="badge-estado ${info.clase}">${escaparHtml(info.etiqueta)}</span>`;
}

function renderBadgeJustificada(justificada) {
    if (justificada) {
        return `<span class="badge-estado badge-justificada">Justificada</span>`;
    }
    return `<span class="badge-estado badge-sin-justificar">Sin justificar</span>`;
}

async function cargarEmpleados() {
    try {
        const snap = await getDocs(collection(db, "empleados"));
        const lista = [];

        snap.forEach((docSnap) => {
            const emp = docSnap.data();
            lista.push({
                uid: docSnap.id,
                nombre: emp.nombre || emp.correo || docSnap.id,
                puesto: emp.puesto || "Por asignar",
                correo: emp.correo || "",
                activo: emp.activo !== false
            });
        });

        lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
        empleadosCache = lista;

        if (filtroEmpleado) {
            filtroEmpleado.innerHTML = [
                `<option value="">Todos los empleados</option>`,
                ...lista.map((emp) => `<option value="${escaparHtml(emp.uid)}">${escaparHtml(emp.nombre)}</option>`)
            ].join("");
        }

        if (selectAusenciaEmpleado) {
            const activos = lista.filter((emp) => emp.activo);
            selectAusenciaEmpleado.innerHTML = [
                `<option value="">Selecciona un empleado...</option>`,
                ...activos.map((emp) => `<option value="${escaparHtml(emp.uid)}">${escaparHtml(emp.nombre)}</option>`)
            ].join("");
        }
    } catch (error) {
        console.error("Error al cargar empleados:", error);
        mostrarAlerta("No se pudo cargar la lista de empleados.", () => cargarEmpleados());
    }
}

async function cargarSinRegistroDelDia() {
    if (!tbodySinRegistro) return;

    const fecha = fechaConsultaDia?.value || obtenerFechaHoy();
    tbodySinRegistro.innerHTML = `
        <tr><td colspan="5" class="text-center text-muted py-4">Verificando registros del día...</td></tr>
    `;

    try {
        const [asistSnap, ausSnap] = await Promise.all([
            getDocs(query(collection(db, "asistencias"), where("fecha", "==", fecha))),
            getDocs(query(collection(db, "ausencias"), where("fecha", "==", fecha)))
        ]);

        const uidsCubiertos = new Set();
        asistSnap.forEach((docSnap) => {
            const uid = docSnap.data().uid;
            if (uid) uidsCubiertos.add(uid);
        });
        ausSnap.forEach((docSnap) => {
            const uid = docSnap.data().uid;
            if (uid) uidsCubiertos.add(uid);
        });

        const sinRegistro = empleadosCache.filter((emp) => emp.activo && !uidsCubiertos.has(emp.uid));
        if (kpiSinRegistro) {
            kpiSinRegistro.textContent = String(sinRegistro.length);
        }

        if (!sinRegistro.length) {
            tbodySinRegistro.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center text-muted py-4">
                        Todo el personal activo cuenta con asistencia o ausencia registrada para el ${escaparHtml(fecha)}.
                    </td>
                </tr>
            `;
            return;
        }

        tbodySinRegistro.innerHTML = sinRegistro.map((emp) => `
            <tr>
                <td class="fw-bold">${escaparHtml(emp.nombre)}</td>
                <td>${escaparHtml(emp.puesto)}</td>
                <td class="small text-muted">${escaparHtml(emp.correo || "-")}</td>
                <td class="text-center"><span class="badge-ausente">Sin entrada</span></td>
                <td class="text-end">
                    <button type="button" class="btn btn-sm btn-admin-sec btn-registrar-falta-dia"
                        data-uid="${escaparHtml(emp.uid)}">
                        Registrar ausencia
                    </button>
                </td>
            </tr>
        `).join("");

        tbodySinRegistro.querySelectorAll(".btn-registrar-falta-dia").forEach((btn) => {
            btn.addEventListener("click", () => {
                abrirModalNuevaAusencia({
                    uid: btn.dataset.uid,
                    fecha
                });
            });
        });
    } catch (error) {
        console.error("Error al consultar personal sin registro:", error);
        tbodySinRegistro.innerHTML = `
            <tr><td colspan="5" class="text-center text-muted py-4">No se pudo verificar el personal sin entrada.</td></tr>
        `;
    }
}

function renderizarAusencias(lista) {
    if (!tbodyAusencias) return;

    if (kpiRegistradas) {
        kpiRegistradas.textContent = String(lista.length);
    }
    if (kpiJustificadas) {
        const justificadas = lista.filter((item) => Boolean(item.justificada)).length;
        kpiJustificadas.textContent = String(justificadas);
    }

    if (!lista.length) {
        tbodyAusencias.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted py-4">
                    No se encontraron ausencias con los filtros seleccionados.
                </td>
            </tr>
        `;
        return;
    }

    tbodyAusencias.innerHTML = lista.map((aus) => `
        <tr>
            <td class="fw-semibold">${escaparHtml(aus.fecha || "-")}</td>
            <td class="fw-bold">${escaparHtml(aus.nombre || "Sin nombre")}</td>
            <td>${escaparHtml(aus.puesto || "-")}</td>
            <td class="text-center">${renderBadgeTipo(aus.tipo)}</td>
            <td class="text-center">${renderBadgeJustificada(aus.justificada)}</td>
            <td>${escaparHtml(aus.motivo || "-")}</td>
            <td class="small text-muted">${escaparHtml(aus.registrado_por || "-")}</td>
            <td class="text-center">
                <div class="d-inline-flex justify-content-center gap-1">
                    <button type="button" class="btn btn-sm btn-admin-sec btn-editar-ausencia"
                        data-id="${escaparHtml(aus.id)}">
                        Editar
                    </button>
                    <button type="button" class="btn btn-sm btn-admin-peligro btn-eliminar-ausencia"
                        data-id="${escaparHtml(aus.id)}">
                        Eliminar
                    </button>
                </div>
            </td>
        </tr>
    `).join("");

    tbodyAusencias.querySelectorAll(".btn-editar-ausencia").forEach((btn) => {
        btn.addEventListener("click", () => {
            const aus = ausenciasActuales.find((item) => item.id === btn.dataset.id);
            if (aus) abrirModalEditarAusencia(aus);
        });
    });

    tbodyAusencias.querySelectorAll(".btn-eliminar-ausencia").forEach((btn) => {
        btn.addEventListener("click", () => {
            const aus = ausenciasActuales.find((item) => item.id === btn.dataset.id);
            if (aus) abrirModalConfirmarEliminar(aus);
        });
    });
}

async function cargarAusencias() {
    if (!tbodyAusencias) return;

    const uidFiltro = filtroEmpleado?.value || "";
    const tipoFiltro = filtroTipo?.value || "";
    const desde = filtroDesde?.value || "";
    const hasta = filtroHasta?.value || "";

    if (desde && hasta && desde > hasta) {
        tbodyAusencias.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-muted py-4">
                    La fecha "Desde" no puede ser mayor que "Hasta".
                </td>
            </tr>
        `;
        return;
    }

    tbodyAusencias.innerHTML = `
        <tr><td colspan="8" class="text-center text-muted py-4">Cargando ausencias...</td></tr>
    `;

    try {
        // Se filtra por fecha en Firestore y por empleado/tipo en cliente para evitar índices compuestos requeridos.
        const constraints = [];
        if (desde) constraints.push(where("fecha", ">=", desde));
        if (hasta) constraints.push(where("fecha", "<=", hasta));

        const q = constraints.length
            ? query(collection(db, "ausencias"), ...constraints)
            : collection(db, "ausencias");

        const snapshot = await getDocs(q);
        const resultados = [];

        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (uidFiltro && data.uid !== uidFiltro) return;
            if (tipoFiltro && data.tipo !== tipoFiltro) return;
            resultados.push({ id: docSnap.id, ...data });
        });

        resultados.sort((a, b) => {
            const cmpFecha = (b.fecha || "").localeCompare(a.fecha || "");
            if (cmpFecha !== 0) return cmpFecha;
            return (a.nombre || "").localeCompare(b.nombre || "", "es");
        });

        ausenciasActuales = resultados;
        renderizarAusencias(ausenciasActuales);
    } catch (error) {
        console.error("Error al cargar ausencias:", error);
        tbodyAusencias.innerHTML = `
            <tr><td colspan="8" class="text-center text-muted py-4">Error al cargar ausencias.</td></tr>
        `;
        mostrarAlerta("No se pudieron cargar las ausencias.", () => cargarAusencias());
    }
}

function abrirModalNuevaAusencia({ uid = "", fecha = "" } = {}) {
    ausenciaEnEdicion = null;

    if (tituloModalAusencia) tituloModalAusencia.textContent = "Registrar ausencia";
    if (subtituloModalAusencia) {
        subtituloModalAusencia.textContent = "Guarda una falta, permiso, incapacidad o vacaciones.";
    }

    if (selectAusenciaEmpleado) {
        selectAusenciaEmpleado.disabled = false;
        selectAusenciaEmpleado.value = uid || "";
        sincronizarCombo(selectAusenciaEmpleado);
    }
    if (inputAusenciaFecha) {
        inputAusenciaFecha.disabled = false;
        inputAusenciaFecha.value = fecha || fechaConsultaDia?.value || obtenerFechaHoy();
        sincronizarFecha(inputAusenciaFecha);
    }
    if (inputAusenciaFechaFin) {
        inputAusenciaFechaFin.value = "";
        sincronizarFecha(inputAusenciaFechaFin);
    }
    if (grupoFechaInicio) {
        grupoFechaInicio.classList.remove("col-12");
        grupoFechaInicio.classList.add("col-6");
    }
    grupoFechaFin?.classList.remove("d-none");

    if (selectAusenciaTipo) {
        selectAusenciaTipo.value = "falta";
        sincronizarCombo(selectAusenciaTipo);
    }
    if (checkAusenciaJustificada) checkAusenciaJustificada.checked = false;
    if (inputAusenciaMotivo) inputAusenciaMotivo.value = "";

    modalAusencia?.classList.remove("d-none");
}

function abrirModalEditarAusencia(ausencia) {
    ausenciaEnEdicion = ausencia;

    if (tituloModalAusencia) tituloModalAusencia.textContent = "Editar ausencia";
    if (subtituloModalAusencia) {
        subtituloModalAusencia.textContent = `${ausencia.nombre || "Empleado"} — ${ausencia.fecha || ""}`;
    }

    if (selectAusenciaEmpleado) {
        if (!Array.from(selectAusenciaEmpleado.options).some((o) => o.value === ausencia.uid)) {
            const opt = document.createElement("option");
            opt.value = ausencia.uid;
            opt.textContent = ausencia.nombre || ausencia.uid;
            selectAusenciaEmpleado.appendChild(opt);
        }
        selectAusenciaEmpleado.value = ausencia.uid || "";
        selectAusenciaEmpleado.disabled = true;
        sincronizarCombo(selectAusenciaEmpleado);
    }
    if (inputAusenciaFecha) {
        inputAusenciaFecha.value = ausencia.fecha || "";
        inputAusenciaFecha.disabled = true;
        sincronizarFecha(inputAusenciaFecha);
    }
    if (grupoFechaInicio) {
        grupoFechaInicio.classList.remove("col-6");
        grupoFechaInicio.classList.add("col-12");
    }
    grupoFechaFin?.classList.add("d-none");

    if (selectAusenciaTipo) {
        selectAusenciaTipo.value = ausencia.tipo || "falta";
        sincronizarCombo(selectAusenciaTipo);
    }
    if (checkAusenciaJustificada) checkAusenciaJustificada.checked = Boolean(ausencia.justificada);
    if (inputAusenciaMotivo) inputAusenciaMotivo.value = ausencia.motivo || "";

    modalAusencia?.classList.remove("d-none");
}

function cerrarModalAusencia() {
    modalAusencia?.classList.add("d-none");
    ausenciaEnEdicion = null;
}

btnNuevaAusencia?.addEventListener("click", () => abrirModalNuevaAusencia());
btnCerrarModalAusencia?.addEventListener("click", cerrarModalAusencia);
modalAusencia?.addEventListener("click", (e) => {
    if (e.target === modalAusencia) cerrarModalAusencia();
});

selectAusenciaTipo?.addEventListener("change", () => {
    if (ausenciaEnEdicion || !checkAusenciaJustificada) return;
    const config = TIPOS_AUSENCIA[selectAusenciaTipo.value];
    if (config) {
        checkAusenciaJustificada.checked = config.justificadaDefault;
    }
});

formAusencia?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const uid = ausenciaEnEdicion?.uid || selectAusenciaEmpleado?.value || "";
    const fechaInicio = ausenciaEnEdicion?.fecha || inputAusenciaFecha?.value || "";
    const fechaFin = ausenciaEnEdicion ? "" : (inputAusenciaFechaFin?.value || "");
    const tipo = selectAusenciaTipo?.value || "falta";
    const justificada = Boolean(checkAusenciaJustificada?.checked);
    const motivo = (inputAusenciaMotivo?.value || "").trim();

    if (!uid || !fechaInicio) {
        mostrarAlerta("Selecciona el empleado y la fecha de la ausencia.");
        return;
    }

    const fechas = fechaFin ? generarRangoFechasIso(fechaInicio, fechaFin) : [fechaInicio];
    if (!fechas) {
        mostrarAlerta(`Verifica el rango de fechas (máximo ${MAX_DIAS_RANGO} días por registro).`);
        return;
    }

    const emp = empleadosCache.find((item) => item.uid === uid);
    const registradoPor = adminActual?.nombre || adminActual?.correo || "Administrador";

    if (btnGuardarAusencia) {
        btnGuardarAusencia.disabled = true;
        btnGuardarAusencia.textContent = "Guardando...";
    }

    try {
        await Promise.all(
            fechas.map((fecha) => {
                const docId = ausenciaEnEdicion?.id || `${uid}_${fecha}`;
                return setDoc(
                    doc(db, "ausencias", docId),
                    {
                        uid,
                        nombre: emp?.nombre || ausenciaEnEdicion?.nombre || "Sin nombre",
                        puesto: emp?.puesto || ausenciaEnEdicion?.puesto || "Por asignar",
                        correo: emp?.correo || ausenciaEnEdicion?.correo || "",
                        fecha,
                        tipo,
                        justificada,
                        motivo,
                        registrado_por: registradoPor,
                        actualizado_el: serverTimestamp()
                    },
                    { merge: true }
                );
            })
        );

        const fueEdicion = Boolean(ausenciaEnEdicion);
        cerrarModalAusencia();
        await Promise.all([cargarSinRegistroDelDia(), cargarAusencias()]);
        mostrarAlerta(
            fueEdicion
                ? "Ausencia actualizada correctamente."
                : fechas.length > 1
                    ? `Se registraron ${fechas.length} días de ausencia.`
                    : "Ausencia registrada correctamente.",
            null,
            "ok"
        );
    } catch (error) {
        console.error("Error al guardar ausencia:", error);
        mostrarAlerta("No se pudo guardar la ausencia. Verifica tus permisos en Firebase.");
    } finally {
        if (btnGuardarAusencia) {
            btnGuardarAusencia.disabled = false;
            btnGuardarAusencia.textContent = "Guardar ausencia";
        }
    }
});

function abrirModalConfirmarEliminar(ausencia) {
    idAusenciaPendienteEliminar = ausencia.id;
    if (textoConfirmarEliminar) {
        textoConfirmarEliminar.textContent =
            `¿Deseas eliminar la ausencia de ${ausencia.nombre || "este empleado"} (${ausencia.fecha || ""})?`;
    }
    modalConfirmarEliminar?.classList.remove("d-none");
}

function cerrarModalConfirmarEliminar() {
    modalConfirmarEliminar?.classList.add("d-none");
    idAusenciaPendienteEliminar = null;
}

btnCancelarEliminar?.addEventListener("click", cerrarModalConfirmarEliminar);
btnCerrarConfirmarEliminar?.addEventListener("click", cerrarModalConfirmarEliminar);
modalConfirmarEliminar?.addEventListener("click", (e) => {
    if (e.target === modalConfirmarEliminar) cerrarModalConfirmarEliminar();
});

btnConfirmarEliminar?.addEventListener("click", async () => {
    if (!idAusenciaPendienteEliminar) return;

    const idAEliminar = idAusenciaPendienteEliminar;
    btnConfirmarEliminar.disabled = true;
    btnConfirmarEliminar.textContent = "Eliminando...";

    try {
        await deleteDoc(doc(db, "ausencias", idAEliminar));
        cerrarModalConfirmarEliminar();
        await Promise.all([cargarSinRegistroDelDia(), cargarAusencias()]);
    } catch (error) {
        console.error("Error al eliminar ausencia:", error);
        cerrarModalConfirmarEliminar();
        mostrarAlerta("No se pudo eliminar la ausencia.");
    } finally {
        btnConfirmarEliminar.disabled = false;
        btnConfirmarEliminar.textContent = "Eliminar";
    }
});

fechaConsultaDia?.addEventListener("change", () => cargarSinRegistroDelDia());

formFiltros?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await cargarAusencias();
});

filtroEmpleado?.addEventListener("change", () => cargarAusencias());
filtroTipo?.addEventListener("change", () => cargarAusencias());
filtroDesde?.addEventListener("change", () => cargarAusencias());
filtroHasta?.addEventListener("change", () => cargarAusencias());

btnLimpiar?.addEventListener("click", async () => {
    if (filtroEmpleado) {
        filtroEmpleado.value = "";
        sincronizarCombo(filtroEmpleado);
    }
    if (filtroTipo) {
        filtroTipo.value = "";
        sincronizarCombo(filtroTipo);
    }
    if (filtroDesde) {
        filtroDesde.value = "";
        sincronizarFecha(filtroDesde);
    }
    if (filtroHasta) {
        filtroHasta.value = "";
        sincronizarFecha(filtroHasta);
    }
    await cargarAusencias();
});

inicializarComboCustom(filtroEmpleado);
inicializarComboCustom(filtroTipo);
inicializarComboCustom(selectAusenciaEmpleado, { compact: true });
inicializarComboCustom(selectAusenciaTipo, { compact: true });

inicializarFechaCustom(fechaConsultaDia, { allowClear: false });
inicializarFechaCustom(filtroDesde);
inicializarFechaCustom(filtroHasta);
inicializarFechaCustom(inputAusenciaFecha, { compact: true, allowClear: false });
inicializarFechaCustom(inputAusenciaFechaFin, { compact: true });

requerirAdmin(async (admin) => {
    adminActual = admin;
    if (fechaConsultaDia) {
        fechaConsultaDia.value = obtenerFechaHoy();
        sincronizarFecha(fechaConsultaDia);
    }

    await cargarEmpleados();
    await Promise.all([
        cargarSinRegistroDelDia(),
        cargarAusencias()
    ]);
});
