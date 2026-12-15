import { db } from "../../js/firebase-config.js";
import { requerirAdmin, obtenerFechaHoy, escaparHtml } from "./admin-guard.js";
import {
    collection,
    doc,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    deleteField,
    query,
    where,
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const formFiltros = document.getElementById("form-filtros-asistencia");
const filtroEmpleado = document.getElementById("filtro-empleado");
const btnDropdownEmpleado = document.getElementById("btn-dropdown-empleado");
const menuEmpleados = document.getElementById("menu-empleados");
const textoEmpleadoSeleccionado = document.getElementById("texto-empleado-seleccionado");

const filtroDesde = document.getElementById("filtro-desde");
const filtroHasta = document.getElementById("filtro-hasta");
const btnLimpiar = document.getElementById("btn-limpiar");

const tbodyAsistencias = document.getElementById("tbody-asistencias");
const tbodyAusencias = document.getElementById("tbody-ausencias");
const tbodyPagos = document.getElementById("tbody-pagos");
const tbodyEmpleados = document.getElementById("tbody-empleados");
const tbodyPuestos = document.getElementById("tbody-puestos");

const modalCorregir = document.getElementById("modal-corregir");
const formCorregir = document.getElementById("form-corregir");
const btnCerrarCorregir = document.getElementById("btn-cerrar-corregir");

const modalError = document.getElementById("modal-error");
const textoEstado = document.getElementById("texto-estado");
const btnReintentar = document.getElementById("btn-reintentar");
const btnCerrarError = document.getElementById("btn-cerrar-error");

let adminActual = null;
let ultimaAccionFallida = null;
let listaEmpleadosCache = [];
let registrosActuales = [];
let registroEnEdicion = null;

function formatearFechaVisible(isoDate) {
    if (!isoDate) return "--/--/----";
    const partes = isoDate.split("-");
    if (partes.length !== 3) return isoDate;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function isoAFechaLocal(isoDate) {
    const [anio, mes, dia] = isoDate.split("-").map(Number);
    return new Date(anio, mes - 1, dia);
}

function fechaLocalAIso(dateObj) {
    const anio = dateObj.getFullYear();
    const mes = String(dateObj.getMonth() + 1).padStart(2, "0");
    const dia = String(dateObj.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function establecerFechaPicker(inputId, isoDate) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const valorLimpio = isoDate || "";
    input.value = valorLimpio;
    const wrapper = input.closest(".fecha-picker-dropdown");
    const textoEl = wrapper?.querySelector(".texto-fecha-picker");
    if (textoEl) {
        textoEl.textContent = formatearFechaVisible(valorLimpio);
    }
}

function inicializarCalendariosPersonalizados() {
    const pickers = document.querySelectorAll(".fecha-picker-dropdown");
    const diasSemana = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"];

    function cerrarTodosCalendarios(excepto = null) {
        pickers.forEach((picker) => {
            if (picker === excepto) return;
            const popover = picker.querySelector(".calendario-custom-popover");
            const btn = picker.querySelector("button.input-fecha-admin");
            popover?.classList.remove("show");
            btn?.setAttribute("aria-expanded", "false");
        });
    }

    pickers.forEach((picker) => {
        const targetId = picker.dataset.pickerTarget;
        const input = document.getElementById(targetId);
        const btn = picker.querySelector("button.input-fecha-admin");
        const popover = picker.querySelector(".calendario-custom-popover");
        if (!input || !btn || !popover) return;

        let fechaVista = input.value ? isoAFechaLocal(input.value) : isoAFechaLocal(obtenerFechaHoy());

        function renderCalendario() {
            const anio = fechaVista.getFullYear();
            const mes = fechaVista.getMonth();
            const primerDiaMes = new Date(anio, mes, 1);
            const offsetLunes = (primerDiaMes.getDay() + 6) % 7;
            const fechaInicioGrilla = new Date(anio, mes, 1 - offsetLunes);
            const hoyIso = obtenerFechaHoy();
            const seleccionadoIso = input.value;

            const tituloMes = primerDiaMes.toLocaleDateString("es-MX", {
                month: "long",
                year: "numeric"
            });

            let celdasHtml = "";
            for (let i = 0; i < 42; i++) {
                const diaActual = new Date(
                    fechaInicioGrilla.getFullYear(),
                    fechaInicioGrilla.getMonth(),
                    fechaInicioGrilla.getDate() + i
                );
                const iso = fechaLocalAIso(diaActual);
                const esOtroMes = diaActual.getMonth() !== mes;
                const esHoy = iso === hoyIso;
                const esSeleccionado = iso === seleccionadoIso;

                const clases = ["cal-dia-btn"];
                if (esOtroMes) clases.push("otro-mes");
                if (esHoy) clases.push("hoy");
                if (esSeleccionado) clases.push("seleccionado");

                celdasHtml += `
                    <button type="button" class="${clases.join(" ")}" data-iso="${iso}">
                        ${diaActual.getDate()}
                    </button>
                `;
            }

            popover.innerHTML = `
                <div class="cal-header">
                    <button type="button" class="cal-nav-btn cal-prev" aria-label="Mes anterior">&#8249;</button>
                    <span class="cal-mes-titulo">${escaparHtml(tituloMes)}</span>
                    <button type="button" class="cal-nav-btn cal-next" aria-label="Mes siguiente">&#8250;</button>
                </div>
                <div class="cal-grid-dias-semana">
                    ${diasSemana.map((d) => `<span>${d}</span>`).join("")}
                </div>
                <div class="cal-grid-fechas mt-1">
                    ${celdasHtml}
                </div>
                <div class="cal-footer">
                    <button type="button" class="cal-accion-btn cal-limpiar-dia">Limpiar</button>
                    <button type="button" class="cal-accion-btn cal-hoy-dia">Hoy</button>
                </div>
            `;

            popover.querySelector(".cal-prev")?.addEventListener("click", (e) => {
                e.stopPropagation();
                fechaVista = new Date(anio, mes - 1, 1);
                renderCalendario();
            });

            popover.querySelector(".cal-next")?.addEventListener("click", (e) => {
                e.stopPropagation();
                fechaVista = new Date(anio, mes + 1, 1);
                renderCalendario();
            });

            popover.querySelectorAll(".cal-dia-btn").forEach((diaBtn) => {
                diaBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    establecerFechaPicker(targetId, diaBtn.dataset.iso);
                    popover.classList.remove("show");
                    btn.setAttribute("aria-expanded", "false");
                });
            });

            popover.querySelector(".cal-limpiar-dia")?.addEventListener("click", (e) => {
                e.stopPropagation();
                establecerFechaPicker(targetId, "");
                popover.classList.remove("show");
                btn.setAttribute("aria-expanded", "false");
            });

            popover.querySelector(".cal-hoy-dia")?.addEventListener("click", (e) => {
                e.stopPropagation();
                const hoy = obtenerFechaHoy();
                fechaVista = isoAFechaLocal(hoy);
                establecerFechaPicker(targetId, hoy);
                popover.classList.remove("show");
                btn.setAttribute("aria-expanded", "false");
            });
        }

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const seAbrira = !popover.classList.contains("show");
            cerrarTodosCalendarios(seAbrira ? picker : null);
            if (seAbrira) {
                fechaVista = input.value ? isoAFechaLocal(input.value) : isoAFechaLocal(obtenerFechaHoy());
                renderCalendario();
                popover.classList.add("show");
                btn.setAttribute("aria-expanded", "true");
            } else {
                popover.classList.remove("show");
                btn.setAttribute("aria-expanded", "false");
            }
        });

        popover.addEventListener("click", (e) => {
            e.stopPropagation();
        });
    });

    document.addEventListener("click", () => {
        cerrarTodosCalendarios();
    });
}

function seleccionarEmpleadoDropdown(valor, etiqueta) {
    filtroEmpleado.value = valor || "";
    textoEmpleadoSeleccionado.textContent = etiqueta || "Todos los empleados";
    menuEmpleados.querySelectorAll(".dropdown-item").forEach((item) => {
        item.classList.toggle("active", item.dataset.value === (valor || ""));
    });
    menuEmpleados.classList.remove("show");
    btnDropdownEmpleado.setAttribute("aria-expanded", "false");
}

btnDropdownEmpleado.addEventListener("click", (e) => {
    e.stopPropagation();
    const seAbrira = !menuEmpleados.classList.contains("show");
    menuEmpleados.classList.toggle("show", seAbrira);
    btnDropdownEmpleado.setAttribute("aria-expanded", String(seAbrira));
});

menuEmpleados.addEventListener("click", (e) => {
    const item = e.target.closest(".dropdown-item");
    if (!item) return;
    seleccionarEmpleadoDropdown(item.dataset.value || "", item.textContent.trim());
});

document.addEventListener("click", (e) => {
    if (!e.target.closest("#dropdown-empleado")) {
        menuEmpleados.classList.remove("show");
        btnDropdownEmpleado.setAttribute("aria-expanded", "false");
    }
});

function formatearHora(timestamp) {
    if (!timestamp) {
        return `<span class="badge badge-hora vacio">--:--</span>`;
    }
    const hora = timestamp.toDate().toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit"
    });
    return `<span class="badge badge-hora">${hora}</span>`;
}

function timestampAInputTime(timestamp) {
    if (!timestamp) return "";
    const d = timestamp.toDate();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
}

function inputTimeATimestamp(fechaStr, timeStr) {
    if (!timeStr) return deleteField();
    const [anio, mes, dia] = fechaStr.split("-").map(Number);
    const [horas, minutos] = timeStr.split(":").map(Number);
    return Timestamp.fromDate(new Date(anio, mes - 1, dia, horas, minutos, 0, 0));
}

function calcularMinutosTrabajados(reg) {
    if (!reg.entrada_turno || !reg.salida_turno) return null;
    const inicio = reg.entrada_turno.toDate().getTime();
    const fin = reg.salida_turno.toDate().getTime();
    let totalMs = fin - inicio;

    if (reg.salida_comida && reg.regreso_comida) {
        const descansoMs = reg.regreso_comida.toDate().getTime() - reg.salida_comida.toDate().getTime();
        if (descansoMs > 0) totalMs -= descansoMs;
    }
    return totalMs > 0 ? Math.floor(totalMs / 60000) : 0;
}

function formatearMinutos(totalMin) {
    if (totalMin === null) return "En turno";
    const horas = Math.floor(totalMin / 60);
    const minutos = String(totalMin % 60).padStart(2, "0");
    return `${horas}h ${minutos}m`;
}

function ocultarAlerta() {
    modalError.classList.add("d-none");
    ultimaAccionFallida = null;
}

// tipo: "error" (predeterminado) o "ok" para avisos de éxito (solo cambia el ícono/color)
function mostrarAlerta(texto, accionReintentar = null, tipo = "error") {
    const esOk = tipo === "ok";
    modalError.querySelector(".error-sheet").classList.toggle("aviso-ok", esOk);
    modalError.querySelector(".error-exclamation").textContent = esOk ? "\u2713" : "!";
    textoEstado.textContent = texto;
    ultimaAccionFallida = typeof accionReintentar === "function" ? accionReintentar : null;
    btnReintentar.classList.toggle("d-none", !ultimaAccionFallida);
    modalError.classList.remove("d-none");
}

btnReintentar.addEventListener("click", () => {
    const accion = ultimaAccionFallida;
    ocultarAlerta();
    if (accion) accion();
});

btnCerrarError.addEventListener("click", ocultarAlerta);
modalError.addEventListener("click", (e) => {
    if (e.target === modalError) ocultarAlerta();
});

document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".admin-nav-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        const destino = btn.dataset.vista;
        document.querySelectorAll(".vista-panel").forEach((panel) => {
            panel.classList.toggle("d-none", panel.id !== destino);
        });
    });
});

async function cargarAsistencias() {
    const uidEmpleado = filtroEmpleado.value.trim();
    const desde = filtroDesde.value.trim();
    const hasta = filtroHasta.value.trim();

    if (desde && hasta && desde > hasta) {
        mostrarAlerta("La fecha 'Desde' no puede ser mayor que la fecha 'Hasta'.");
        return;
    }

    tbodyAsistencias.innerHTML = `
        <tr><td colspan="8" class="text-center text-muted py-4">Cargando asistencias...</td></tr>
    `;

    try {
        const condiciones = [];
        if (desde) condiciones.push(where("fecha", ">=", desde));
        if (hasta) condiciones.push(where("fecha", "<=", hasta));

        const ref = collection(db, "asistencias");
        const q = condiciones.length > 0 ? query(ref, ...condiciones) : ref;
        const snapshot = await getDocs(q);

        registrosActuales = [];
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (uidEmpleado && data.uid !== uidEmpleado) return;
            registrosActuales.push({ id: docSnap.id, ...data });
        });

        registrosActuales.sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));

        if (registrosActuales.length === 0) {
            tbodyAsistencias.innerHTML = `
                <tr><td colspan="8" class="text-center text-muted py-4">No hay registros de asistencia para los filtros indicados.</td></tr>
            `;
            renderizarAusencias();
            return;
        }

        tbodyAsistencias.innerHTML = registrosActuales.map((reg) => `
            <tr>
                <td class="fw-semibold">${escaparHtml(reg.fecha || "-")}</td>
                <td class="fw-bold">${escaparHtml(reg.nombre || "Sin nombre")}</td>
                <td class="text-center">${formatearHora(reg.entrada_turno)}</td>
                <td class="text-center">${formatearHora(reg.salida_comida)}</td>
                <td class="text-center">${formatearHora(reg.regreso_comida)}</td>
                <td class="text-center">${formatearHora(reg.salida_turno)}</td>
                <td>${escaparHtml(reg.corregido_por || "-")}</td>
                <td class="text-end">
                    <div class="d-inline-flex gap-2">
                        <button type="button" class="btn btn-sm btn-admin-sec btn-corregir" data-id="${escaparHtml(reg.id)}">
                            Corregir
                        </button>
                        <button type="button" class="btn btn-sm btn-admin-peligro btn-eliminar" data-id="${escaparHtml(reg.id)}">
                            Eliminar
                        </button>
                    </div>
                </td>
            </tr>
        `).join("");

        document.querySelectorAll(".btn-corregir").forEach((btn) => {
            btn.addEventListener("click", () => abrirModalCorregir(btn.dataset.id));
        });

        document.querySelectorAll(".btn-eliminar").forEach((btn) => {
            btn.addEventListener("click", () => eliminarRegistro(btn.dataset.id));
        });

        renderizarAusencias();
    } catch (error) {
        console.error("Error al cargar asistencias:", error);
        tbodyAsistencias.innerHTML = `
            <tr><td colspan="8" class="text-center text-muted py-4">Error al cargar registros.</td></tr>
        `;
        mostrarAlerta("No se pudieron consultar las asistencias.", cargarAsistencias);
    }
}

function abrirModalCorregir(idRegistro) {
    const reg = registrosActuales.find((r) => r.id === idRegistro);
    if (!reg) return;

    registroEnEdicion = reg;
    document.getElementById("subtitulo-corregir").textContent =
        `${reg.nombre || "Empleado"} — Fecha: ${reg.fecha || ""}`;

    document.getElementById("hora-corregir-entrada").value = timestampAInputTime(reg.entrada_turno);
    document.getElementById("hora-corregir-descanso").value = timestampAInputTime(reg.salida_comida);
    document.getElementById("hora-corregir-regreso").value = timestampAInputTime(reg.regreso_comida);
    document.getElementById("hora-corregir-salida").value = timestampAInputTime(reg.salida_turno);

    modalCorregir.classList.remove("d-none");
}

function cerrarModalCorregir() {
    modalCorregir.classList.add("d-none");
    registroEnEdicion = null;
}

btnCerrarCorregir.addEventListener("click", cerrarModalCorregir);
modalCorregir.addEventListener("click", (e) => {
    if (e.target === modalCorregir) cerrarModalCorregir();
});

formCorregir.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!registroEnEdicion || !registroEnEdicion.fecha) return;

    const fecha = registroEnEdicion.fecha;
    const datosActualizados = {
        entrada_turno: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-entrada").value),
        salida_comida: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-descanso").value),
        regreso_comida: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-regreso").value),
        salida_turno: inputTimeATimestamp(fecha, document.getElementById("hora-corregir-salida").value),
        corregido_por: adminActual?.nombre || adminActual?.correo || "Administrador"
    };

    try {
        await updateDoc(doc(db, "asistencias", registroEnEdicion.id), datosActualizados);
        cerrarModalCorregir();
        await cargarAsistencias();
    } catch (error) {
        console.error("Error al guardar corrección:", error);
        mostrarAlerta("No se pudo guardar la corrección.");
    }
});

async function eliminarRegistro(idRegistro) {
    const confirmar = window.confirm("¿Seguro que deseas eliminar este registro de asistencia?");
    if (!confirmar) return;

    try {
        await deleteDoc(doc(db, "asistencias", idRegistro));
        await cargarAsistencias();
    } catch (error) {
        console.error("Error al eliminar registro:", error);
        mostrarAlerta("No se pudo eliminar el registro.");
    }
}

function renderizarAusencias() {
    const fechaReferencia = filtroHasta.value || filtroDesde.value || obtenerFechaHoy();
    const uidsPresentes = new Set(
        registrosActuales.filter((r) => r.fecha === fechaReferencia).map((r) => r.uid)
    );
    const ausentes = listaEmpleadosCache.filter((emp) => emp.activo !== false && !uidsPresentes.has(emp.uid));

    if (ausentes.length === 0) {
        tbodyAusencias.innerHTML = `
            <tr><td colspan="4" class="text-center text-muted py-4">Todo el personal tiene registro para el ${escaparHtml(fechaReferencia)}.</td></tr>
        `;
        return;
    }

    tbodyAusencias.innerHTML = ausentes.map((emp) => `
        <tr>
            <td class="fw-bold">${escaparHtml(emp.nombre)}</td>
            <td>${escaparHtml(emp.puesto || "Por asignar")}</td>
            <td class="small text-muted">${escaparHtml(emp.correo || "")}</td>
            <td class="text-end"><span class="badge badge-ausente">Sin entrada</span></td>
        </tr>
    `).join("");
}

document.getElementById("btn-calcular-pagos").addEventListener("click", async () => {
    const inicio = document.getElementById("pago-inicio").value;
    const fin = document.getElementById("pago-fin").value;

    if (!inicio || !fin || inicio > fin) {
        mostrarAlerta("Selecciona un rango de fechas válido.");
        return;
    }

    tbodyPagos.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-4">Calculando...</td></tr>`;

    try {
        const q = query(
            collection(db, "asistencias"),
            where("fecha", ">=", inicio),
            where("fecha", "<=", fin)
        );
        const snapshot = await getDocs(q);
        const resumen = {};

        snapshot.forEach((docSnap) => {
            const reg = docSnap.data();
            const min = calcularMinutosTrabajados(reg) ?? 0;
            if (!resumen[reg.uid]) {
                resumen[reg.uid] = { dias: 0, minutos: 0 };
            }
            resumen[reg.uid].dias += 1;
            resumen[reg.uid].minutos += min;
        });

        tbodyPagos.innerHTML = listaEmpleadosCache.map((emp) => {
            const data = resumen[emp.uid] || { dias: 0, minutos: 0 };
            return `
                <tr>
                    <td class="fw-bold">${escaparHtml(emp.nombre)}</td>
                    <td>${escaparHtml(emp.puesto || "Por asignar")}</td>
                    <td class="text-center">${data.dias}</td>
                    <td class="text-end fw-bold">${formatearMinutos(data.minutos)}</td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error("Error al calcular pagos:", error);
        tbodyPagos.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-4">Error al calcular pagos.</td></tr>`;
        mostrarAlerta("No se pudo calcular el resumen de horas.");
    }
});

document.getElementById("form-autorizar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inputCorreo = document.getElementById("nuevo-correo");
    const inputPuesto = document.getElementById("nuevo-puesto");
    const btnSubmit = e.target.querySelector("button[type='submit']");

    const correo = inputCorreo.value.trim().toLowerCase();
    const puesto = inputPuesto.value.trim() || "Por asignar";

    btnSubmit.disabled = true;
    btnSubmit.textContent = "Guardando...";

    try {
        await setDoc(doc(db, "autorizados", correo), {
            correo,
            puesto,
            autorizadoEl: new Date().toISOString()
        });
        inputCorreo.value = "";
        inputPuesto.value = "";
        mostrarAlerta(`Correo ${correo} autorizado. Ya puede iniciar sesión.`, null, "ok");
    } catch (error) {
        console.error("Error al autorizar correo:", error);
        mostrarAlerta("No se pudo autorizar el correo. Verifica tus permisos.");
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = "Autorizar correo";
    }
});

async function cargarEmpleados() {
    try {
        const snapshot = await getDocs(collection(db, "empleados"));
        listaEmpleadosCache = [];

        if (snapshot.empty) {
            tbodyEmpleados.innerHTML = `
                <tr><td colspan="5" class="text-center text-muted py-4">No hay personal registrado.</td></tr>
            `;
            return;
        }

        const filas = [];
        snapshot.forEach((docSnap) => {
            const emp = { uid: docSnap.id, ...docSnap.data() };
            listaEmpleadosCache.push(emp);
            filas.push(`
                <tr data-uid="${escaparHtml(emp.uid)}">
                    <td class="fw-bold">${escaparHtml(emp.nombre || "Sin nombre")}</td>
                    <td class="small text-muted">${escaparHtml(emp.correo || "")}</td>
                    <td>
                        <input type="text" class="form-control form-control-sm input-puesto"
                               value="${escaparHtml(emp.puesto || "Por asignar")}" aria-label="Puesto">
                    </td>
                    <td>
                        <select class="form-select form-select-sm select-rol" aria-label="Rol">
                            <option value="empleado" ${emp.rol === "empleado" ? "selected" : ""}>Empleado</option>
                            <option value="admin" ${emp.rol === "admin" ? "selected" : ""}>Admin</option>
                        </select>
                    </td>
                    <td class="text-end">
                        <button type="button" class="btn btn-sm btn-admin-sec btn-guardar-emp">
                            Guardar
                        </button>
                    </td>
                </tr>
            `);
        });

        tbodyEmpleados.innerHTML = filas.join("");

        const ordenados = [...listaEmpleadosCache].sort((a, b) =>
            (a.nombre || "").localeCompare(b.nombre || "", "es")
        );

        menuEmpleados.innerHTML = `
            <li>
                <button type="button" class="dropdown-item active" data-value="">
                    Todos los empleados
                </button>
            </li>
            ${ordenados.map((emp) => {
                const etiqueta = emp.nombre || emp.correo || emp.uid;
                return `
                    <li>
                        <button type="button" class="dropdown-item" data-value="${escaparHtml(emp.uid)}">
                            ${escaparHtml(etiqueta)}
                        </button>
                    </li>
                `;
            }).join("")}
        `;

        seleccionarEmpleadoDropdown("", "Todos los empleados");

        document.querySelectorAll(".btn-guardar-emp").forEach((btn) => {
            btn.addEventListener("click", async (e) => {
                const fila = e.target.closest("tr");
                const uid = fila.dataset.uid;
                const nuevoPuesto = fila.querySelector(".input-puesto").value.trim() || "Por asignar";
                const nuevoRol = fila.querySelector(".select-rol").value;

                btn.disabled = true;
                btn.textContent = "Guardando...";

                try {
                    await updateDoc(doc(db, "empleados", uid), {
                        puesto: nuevoPuesto,
                        rol: nuevoRol
                    });
                    btn.textContent = "Guardado";
                    setTimeout(() => {
                        btn.disabled = false;
                        btn.textContent = "Guardar";
                    }, 1500);
                } catch (error) {
                    console.error("Error al guardar empleado:", error);
                    btn.disabled = false;
                    btn.textContent = "Guardar";
                    mostrarAlerta("No se pudieron guardar los cambios del empleado.");
                }
            });
        });
    } catch (error) {
        console.error("Error al cargar empleados:", error);
        mostrarAlerta("No se pudo cargar la lista de personal.", () => cargarEmpleados());
    }
}

document.getElementById("form-puesto").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inputNombre = document.getElementById("nombre-puesto");
    const inputTarifa = document.getElementById("tarifa-puesto");
    const nombre = inputNombre.value.trim();
    const tarifa = parseFloat(inputTarifa.value) || 0;
    const id = nombre.toLowerCase().replace(/\s+/g, "_");

    try {
        await setDoc(doc(db, "puestos", id), { nombre, tarifa });
        inputNombre.value = "";
        inputTarifa.value = "";
        await cargarPuestos();
    } catch (error) {
        console.error("Error al guardar puesto:", error);
        mostrarAlerta("No se pudo guardar el puesto. Verifica tus reglas de Firestore.");
    }
});

async function cargarPuestos() {
    try {
        const snapshot = await getDocs(collection(db, "puestos"));
        if (snapshot.empty) {
            tbodyPuestos.innerHTML = `
                <tr><td colspan="3" class="text-center text-muted py-4">Aún no hay puestos registrados.</td></tr>
            `;
            return;
        }

        const filas = [];
        snapshot.forEach((docSnap) => {
            const p = docSnap.data();
            filas.push(`
                <tr>
                    <td class="fw-bold">${escaparHtml(p.nombre)}</td>
                    <td class="text-end">$${Number(p.tarifa || 0).toFixed(2)} / hr</td>
                    <td class="text-end">
                        <button type="button" class="btn btn-sm btn-admin-peligro btn-eliminar-puesto" data-id="${escaparHtml(docSnap.id)}">
                            Eliminar
                        </button>
                    </td>
                </tr>
            `);
        });

        tbodyPuestos.innerHTML = filas.join("");

        document.querySelectorAll(".btn-eliminar-puesto").forEach((btn) => {
            btn.addEventListener("click", async () => {
                try {
                    await deleteDoc(doc(db, "puestos", btn.dataset.id));
                    await cargarPuestos();
                } catch (error) {
                    console.error("Error al eliminar puesto:", error);
                    mostrarAlerta("No se pudo eliminar el puesto.");
                }
            });
        });
    } catch (error) {
        console.error("Error al cargar puestos:", error);
        tbodyPuestos.innerHTML = `
            <tr><td colspan="3" class="text-center text-muted py-4">Sin puestos configurados.</td></tr>
        `;
    }
}

formFiltros.addEventListener("submit", async (e) => {
    e.preventDefault();
    await cargarAsistencias();
});

btnLimpiar.addEventListener("click", async () => {
    seleccionarEmpleadoDropdown("", "Todos los empleados");
    establecerFechaPicker("filtro-desde", "");
    establecerFechaPicker("filtro-hasta", "");
    await cargarAsistencias();
});

inicializarCalendariosPersonalizados();

requerirAdmin(async (admin) => {
    adminActual = admin;
    const hoy = obtenerFechaHoy();
    establecerFechaPicker("pago-inicio", hoy);
    establecerFechaPicker("pago-fin", hoy);

    await cargarEmpleados();
    await Promise.all([
        cargarAsistencias(),
        cargarPuestos()
    ]);
});

const botonesNavAdmin = document.querySelectorAll(".admin-nav-btn[data-vista]");
const panelesAdmin = document.querySelectorAll(".vista-panel");

function mostrarVistaAdmin(vistaId) {
    panelesAdmin.forEach((panel) => {
        panel.classList.toggle("d-none", panel.id !== vistaId);
    });

    botonesNavAdmin.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.vista === vistaId);
    });
}

botonesNavAdmin.forEach((btn) => {
    btn.addEventListener("click", () => {
        mostrarVistaAdmin(btn.dataset.vista);
    });
});