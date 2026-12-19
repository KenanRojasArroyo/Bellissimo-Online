function normalizarTexto(texto) {
    return (texto || "")
        .toString()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

const instanciasCombo = new WeakMap();

export function inicializarComboCustom(selectEl) {
    if (!selectEl || instanciasCombo.has(selectEl)) return;

    const wrapper = document.createElement("div");
    wrapper.className = "combo-custom";

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add("combo-native-hidden");
    selectEl.setAttribute("tabindex", "-1");

    const control = document.createElement("div");
    control.className = "combo-custom-control";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "combo-custom-input";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");

    const btnChevron = document.createElement("button");
    btnChevron.type = "button";
    btnChevron.className = "combo-custom-toggle";
    btnChevron.tabIndex = -1;
    btnChevron.setAttribute("aria-label", "Mostrar opciones");
    btnChevron.innerHTML = `<i class="bi bi-chevron-down combo-custom-chevron" aria-hidden="true"></i>`;

    control.appendChild(input);
    control.appendChild(btnChevron);

    const menu = document.createElement("ul");
    menu.className = "combo-custom-menu";
    menu.setAttribute("role", "listbox");

    wrapper.appendChild(control);
    wrapper.appendChild(menu);

    let indiceActivo = -1;

    function obtenerEtiquetaPorDefecto() {
        const optDefecto = Array.from(selectEl.options).find((o) => o.value === "");
        return optDefecto ? optDefecto.textContent.trim() : "Todos los empleados";
    }

    function obtenerEtiquetaSeleccionada() {
        const opt = selectEl.options[selectEl.selectedIndex];
        return opt ? opt.textContent.trim() : obtenerEtiquetaPorDefecto();
    }

    function sincronizarInputConSeleccion() {
        input.value = obtenerEtiquetaSeleccionada();
        input.placeholder = obtenerEtiquetaPorDefecto();
        const deshabilitado = selectEl.disabled;
        wrapper.classList.toggle("is-disabled", deshabilitado);
        input.disabled = deshabilitado;
        btnChevron.disabled = deshabilitado;
    }

    function renderizarOpciones(filtro = "") {
        const consulta = normalizarTexto(filtro);
        const valorActual = selectEl.value;
        const opciones = Array.from(selectEl.options);

        menu.innerHTML = "";
        indiceActivo = -1;

        let coincidencias = 0;

        opciones.forEach((opt) => {
            const etiqueta = opt.textContent.trim();
            if (consulta && !normalizarTexto(etiqueta).includes(consulta)) return;

            coincidencias++;
            const esSeleccionada = opt.value === valorActual;

            const li = document.createElement("li");
            const itemBtn = document.createElement("button");
            itemBtn.type = "button";
            itemBtn.className = "combo-custom-opcion";
            if (esSeleccionada) itemBtn.classList.add("is-selected");
            itemBtn.setAttribute("role", "option");
            itemBtn.setAttribute("aria-selected", String(esSeleccionada));
            itemBtn.dataset.value = opt.value;

            const spanTexto = document.createElement("span");
            spanTexto.className = "combo-custom-opcion-texto";
            spanTexto.textContent = etiqueta;

            itemBtn.appendChild(spanTexto);

            if (esSeleccionada) {
                const check = document.createElement("i");
                check.className = "bi bi-check2 combo-custom-check";
                check.setAttribute("aria-hidden", "true");
                itemBtn.appendChild(check);
            }

            itemBtn.addEventListener("mousedown", (e) => {
                // Evita que el input pierda el foco antes de seleccionar
                e.preventDefault();
            });

            itemBtn.addEventListener("click", () => {
                seleccionarValor(opt.value);
            });

            li.appendChild(itemBtn);
            menu.appendChild(li);
        });

        if (coincidencias === 0) {
            const liVacio = document.createElement("li");
            liVacio.className = "combo-custom-vacio";
            liVacio.textContent = "Sin resultados";
            menu.appendChild(liVacio);
        }
    }

    function seleccionarValor(nuevoValor) {
        const cambio = selectEl.value !== nuevoValor;
        selectEl.value = nuevoValor;
        sincronizarInputConSeleccion();
        cerrarMenu();
        if (cambio) {
            selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }

    function actualizarResalteTeclado(items) {
        items.forEach((el, i) => {
            el.classList.toggle("is-highlighted", i === indiceActivo);
        });
        if (indiceActivo >= 0 && items[indiceActivo]) {
            items[indiceActivo].scrollIntoView({ block: "nearest" });
        }
    }

    function abrirMenu(mostrarTodo = true) {
        if (selectEl.disabled) return;
        document.querySelectorAll(".combo-custom.is-open").forEach((otro) => {
            if (otro !== wrapper) {
                otro.classList.remove("is-open");
                otro.querySelector(".combo-custom-input")?.setAttribute("aria-expanded", "false");
            }
        });
        renderizarOpciones(mostrarTodo ? "" : input.value);
        wrapper.classList.add("is-open");
        input.setAttribute("aria-expanded", "true");
    }

    function cerrarMenu() {
        wrapper.classList.remove("is-open");
        input.setAttribute("aria-expanded", "false");
        indiceActivo = -1;
    }

    // Al hacer focus, selecciona todo el texto para escribir directo encima
    input.addEventListener("focus", () => {
        if (selectEl.disabled) return;
        abrirMenu(true);
        requestAnimationFrame(() => input.select());
    });

    input.addEventListener("click", () => {
        if (!wrapper.classList.contains("is-open")) {
            abrirMenu(true);
            requestAnimationFrame(() => input.select());
        }
    });

    // Filtra con cada tecla pulsada
    input.addEventListener("input", () => {
        if (!wrapper.classList.contains("is-open")) {
            wrapper.classList.add("is-open");
            input.setAttribute("aria-expanded", "true");
        }
        renderizarOpciones(input.value);
    });

    // Navegacion con flechas, Enter y Escape
    input.addEventListener("keydown", (e) => {
        const items = Array.from(menu.querySelectorAll(".combo-custom-opcion"));

        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!wrapper.classList.contains("is-open")) abrirMenu(true);
            if (items.length) {
                indiceActivo = (indiceActivo + 1) % items.length;
                actualizarResalteTeclado(items);
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (items.length) {
                indiceActivo = (indiceActivo - 1 + items.length) % items.length;
                actualizarResalteTeclado(items);
            }
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (indiceActivo >= 0 && items[indiceActivo]) {
                items[indiceActivo].click();
            } else if (items.length > 0) {
                items[0].click();
            }
        } else if (e.key === "Escape") {
            sincronizarInputConSeleccion();
            cerrarMenu();
            input.blur();
        }
    });

    // Si el usuario borra el texto y sale, vuelve a "Todos los empleados"
    input.addEventListener("blur", () => {
        setTimeout(() => {
            if (wrapper.contains(document.activeElement)) return;
            const textoLimpio = input.value.trim();
            if (textoLimpio === "") {
                seleccionarValor("");
            } else {
                sincronizarInputConSeleccion();
                cerrarMenu();
            }
        }, 120);
    });

    btnChevron.addEventListener("click", (e) => {
        e.stopPropagation();
        if (wrapper.classList.contains("is-open")) {
            cerrarMenu();
            sincronizarInputConSeleccion();
        } else {
            input.focus();
        }
    });

    document.addEventListener("click", (e) => {
        if (!wrapper.contains(e.target)) {
            sincronizarInputConSeleccion();
            cerrarMenu();
        }
    });

    const observer = new MutationObserver(() => {
        sincronizarInputConSeleccion();
        if (wrapper.classList.contains("is-open")) {
            renderizarOpciones("");
        }
    });
    observer.observe(selectEl, { childList: true, subtree: true, attributes: true });

    instanciasCombo.set(selectEl, { sincronizarInputConSeleccion, renderizarOpciones, cerrarMenu });
    sincronizarInputConSeleccion();
}

export function sincronizarCombo(selectEl) {
    const inst = instanciasCombo.get(selectEl);
    if (!inst) return;
    inst.sincronizarInputConSeleccion();
    inst.renderizarOpciones("");
}