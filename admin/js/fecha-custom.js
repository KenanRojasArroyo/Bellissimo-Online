import { obtenerFechaHoy } from "./admin-guard.js";

const DIAS_SEMANA = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"];
const instanciasFecha = new WeakMap();

function isoAFechaLocal(isoDate) {
    if (!isoDate) return null;
    const partes = isoDate.split("-").map(Number);
    if (partes.length !== 3 || partes.some(Number.isNaN)) return null;
    return new Date(partes[0], partes[1] - 1, partes[2]);
}

function fechaLocalAIso(dateObj) {
    const anio = dateObj.getFullYear();
    const mes = String(dateObj.getMonth() + 1).padStart(2, "0");
    const dia = String(dateObj.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function formatearFechaVisible(isoDate) {
    if (!isoDate) return "dd/mm/aaaa";
    const partes = isoDate.split("-");
    if (partes.length !== 3) return isoDate;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function cerrarTodosLosCalendarios(excepto = null) {
    document.querySelectorAll(".fecha-picker-dropdown.is-open").forEach((wrapper) => {
        if (wrapper === excepto) return;
        wrapper.classList.remove("is-open", "align-right");
        wrapper.querySelector(".fecha-custom-btn")?.setAttribute("aria-expanded", "false");
    });
}

document.addEventListener("click", (e) => {
    if (!e.target.closest(".fecha-picker-dropdown")) {
        cerrarTodosLosCalendarios();
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const abierto = document.querySelector(".fecha-picker-dropdown.is-open");
        if (abierto) {
            cerrarTodosLosCalendarios();
            abierto.querySelector(".fecha-custom-btn")?.focus();
        }
    }
});

export function sincronizarFecha(inputEl) {
    const inst = instanciasFecha.get(inputEl);
    inst?.sincronizar();
}

export function inicializarFechaCustom(inputEl, { compact = false, allowClear = true } = {}) {
    if (!inputEl || instanciasFecha.has(inputEl)) {
        return instanciasFecha.get(inputEl);
    }

    const wrapper = document.createElement("div");
    wrapper.className = compact
        ? "fecha-picker-dropdown fecha-picker-compact"
        : "fecha-picker-dropdown";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fecha-custom-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");

    const labelSpan = document.createElement("span");
    labelSpan.className = "fecha-custom-texto";

    const icon = document.createElement("i");
    icon.className = "bi bi-calendar3 fecha-custom-icono";
    icon.setAttribute("aria-hidden", "true");

    btn.appendChild(labelSpan);
    btn.appendChild(icon);

    const popover = document.createElement("div");
    popover.className = "calendario-custom-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", "Seleccionar fecha");

    inputEl.parentNode.insertBefore(wrapper, inputEl);
    wrapper.appendChild(inputEl);
    wrapper.appendChild(btn);
    wrapper.appendChild(popover);

    inputEl.classList.add("fecha-native-hidden");
    inputEl.tabIndex = -1;
    inputEl.setAttribute("aria-hidden", "true");

    let fechaVista = isoAFechaLocal(inputEl.value) || isoAFechaLocal(obtenerFechaHoy());

    function establecerValor(nuevoIso) {
        const valorAnterior = inputEl.value;
        inputEl.value = nuevoIso || "";
        sincronizar();
        if (valorAnterior !== inputEl.value) {
            inputEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }

    function sincronizar() {
        const tieneValor = Boolean(inputEl.value);
        labelSpan.textContent = formatearFechaVisible(inputEl.value);
        labelSpan.classList.toggle("is-placeholder", !tieneValor);
        btn.disabled = inputEl.disabled;
        wrapper.classList.toggle("is-disabled", inputEl.disabled);
    }

    function renderCalendario() {
        const anio = fechaVista.getFullYear();
        const mes = fechaVista.getMonth();
        const primerDiaMes = new Date(anio, mes, 1);
        const offsetLunes = (primerDiaMes.getDay() + 6) % 7;
        const fechaInicioGrilla = new Date(anio, mes, 1 - offsetLunes);
        const hoyIso = obtenerFechaHoy();
        const seleccionadoIso = inputEl.value;

        const tituloMes = primerDiaMes.toLocaleDateString("es-MX", {
            month: "long",
            year: "numeric"
        });

        popover.innerHTML = "";

        const header = document.createElement("div");
        header.className = "cal-header";

        const btnPrev = document.createElement("button");
        btnPrev.type = "button";
        btnPrev.className = "cal-nav-btn";
        btnPrev.setAttribute("aria-label", "Mes anterior");
        btnPrev.innerHTML = `<i class="bi bi-chevron-left"></i>`;

        const tituloEl = document.createElement("span");
        tituloEl.className = "cal-mes-titulo";
        tituloEl.textContent = tituloMes;

        const btnNext = document.createElement("button");
        btnNext.type = "button";
        btnNext.className = "cal-nav-btn";
        btnNext.setAttribute("aria-label", "Mes siguiente");
        btnNext.innerHTML = `<i class="bi bi-chevron-right"></i>`;

        header.appendChild(btnPrev);
        header.appendChild(tituloEl);
        header.appendChild(btnNext);

        const gridSemana = document.createElement("div");
        gridSemana.className = "cal-grid-dias-semana";
        DIAS_SEMANA.forEach((dia) => {
            const span = document.createElement("span");
            span.textContent = dia;
            gridSemana.appendChild(span);
        });

        const gridFechas = document.createElement("div");
        gridFechas.className = "cal-grid-fechas mt-1";

        for (let i = 0; i < 42; i++) {
            const diaActual = new Date(
                fechaInicioGrilla.getFullYear(),
                fechaInicioGrilla.getMonth(),
                fechaInicioGrilla.getDate() + i
            );
            const iso = fechaLocalAIso(diaActual);

            const diaBtn = document.createElement("button");
            diaBtn.type = "button";
            diaBtn.className = "cal-dia-btn";
            diaBtn.textContent = String(diaActual.getDate());
            if (diaActual.getMonth() !== mes) diaBtn.classList.add("otro-mes");
            if (iso === hoyIso) diaBtn.classList.add("hoy");
            if (iso === seleccionadoIso) diaBtn.classList.add("seleccionado");

            diaBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                establecerValor(iso);
                cerrarCalendario();
                btn.focus();
            });

            gridFechas.appendChild(diaBtn);
        }

        const footer = document.createElement("div");
        footer.className = "cal-footer";

        if (allowClear) {
            const btnLimpiar = document.createElement("button");
            btnLimpiar.type = "button";
            btnLimpiar.className = "cal-accion-btn";
            btnLimpiar.textContent = "Limpiar";
            btnLimpiar.addEventListener("click", (e) => {
                e.stopPropagation();
                establecerValor("");
                cerrarCalendario();
                btn.focus();
            });
            footer.appendChild(btnLimpiar);
        } else {
            const spacer = document.createElement("span");
            footer.appendChild(spacer);
        }

        const btnHoy = document.createElement("button");
        btnHoy.type = "button";
        btnHoy.className = "cal-accion-btn";
        btnHoy.textContent = "Hoy";
        btnHoy.addEventListener("click", (e) => {
            e.stopPropagation();
            const hoy = obtenerFechaHoy();
            fechaVista = isoAFechaLocal(hoy);
            establecerValor(hoy);
            cerrarCalendario();
            btn.focus();
        });
        footer.appendChild(btnHoy);

        btnPrev.addEventListener("click", (e) => {
            e.stopPropagation();
            fechaVista = new Date(anio, mes - 1, 1);
            renderCalendario();
        });

        btnNext.addEventListener("click", (e) => {
            e.stopPropagation();
            fechaVista = new Date(anio, mes + 1, 1);
            renderCalendario();
        });

        popover.appendChild(header);
        popover.appendChild(gridSemana);
        popover.appendChild(gridFechas);
        popover.appendChild(footer);
    }

    function abrirCalendario() {
        if (inputEl.disabled) return;
        cerrarTodosLosCalendarios(wrapper);
        document.querySelectorAll(".combo-custom.is-open").forEach((c) => {
            c.classList.remove("is-open");
            c.querySelector(".combo-custom-btn")?.setAttribute("aria-expanded", "false");
        });

        fechaVista = isoAFechaLocal(inputEl.value) || isoAFechaLocal(obtenerFechaHoy());
        renderCalendario();

        wrapper.classList.remove("align-right");
        wrapper.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");

        const rect = popover.getBoundingClientRect();
        if (rect.right > window.innerWidth - 12) {
            wrapper.classList.add("align-right");
        }
    }

    function cerrarCalendario() {
        wrapper.classList.remove("is-open", "align-right");
        btn.setAttribute("aria-expanded", "false");
    }

    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (wrapper.classList.contains("is-open")) {
            cerrarCalendario();
        } else {
            abrirCalendario();
        }
    });

    popover.addEventListener("click", (e) => {
        e.stopPropagation();
    });

    inputEl.addEventListener("change", sincronizar);
    inputEl.addEventListener("focus", () => {
        if (!inputEl.disabled) btn.focus();
    });

    const observer = new MutationObserver(() => {
        sincronizar();
    });
    observer.observe(inputEl, { attributes: true, attributeFilter: ["disabled"] });

    sincronizar();

    const api = { sincronizar };
    instanciasFecha.set(inputEl, api);
    return api;
}
