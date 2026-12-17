const instanciasCombo = new WeakMap();

function cerrarTodosLosCombos(excepto = null) {
    document.querySelectorAll(".combo-custom.is-open").forEach((wrapper) => {
        if (wrapper === excepto) return;
        wrapper.classList.remove("is-open");
        const btn = wrapper.querySelector(".combo-custom-btn");
        btn?.setAttribute("aria-expanded", "false");
    });
}

function cerrarCalendariosAbiertos() {
    document.querySelectorAll(".fecha-picker-dropdown.is-open").forEach((cal) => {
        cal.classList.remove("is-open", "align-right");
        cal.querySelector(".fecha-custom-btn")?.setAttribute("aria-expanded", "false");
    });
}

document.addEventListener("click", (e) => {
    if (!e.target.closest(".combo-custom")) {
        cerrarTodosLosCombos();
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const abierto = document.querySelector(".combo-custom.is-open");
        if (abierto) {
            cerrarTodosLosCombos();
            abierto.querySelector(".combo-custom-btn")?.focus();
        }
    }
});

export function sincronizarCombo(selectEl) {
    const inst = instanciasCombo.get(selectEl);
    inst?.sincronizar();
}

export function inicializarComboCustom(selectEl, { compact = false } = {}) {
    if (!selectEl || instanciasCombo.has(selectEl)) {
        return instanciasCombo.get(selectEl);
    }

    const wrapper = document.createElement("div");
    wrapper.className = compact ? "combo-custom combo-custom-compact" : "combo-custom";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "combo-custom-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");

    const labelSpan = document.createElement("span");
    labelSpan.className = "combo-custom-texto";

    const chevron = document.createElement("i");
    chevron.className = "bi bi-chevron-down combo-custom-chevron";
    chevron.setAttribute("aria-hidden", "true");

    btn.appendChild(labelSpan);
    btn.appendChild(chevron);

    const menu = document.createElement("ul");
    menu.className = "combo-custom-menu";
    menu.setAttribute("role", "listbox");

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    wrapper.appendChild(btn);
    wrapper.appendChild(menu);

    selectEl.classList.add("combo-native-hidden");
    selectEl.tabIndex = -1;
    selectEl.setAttribute("aria-hidden", "true");

    function abrirMenu() {
        if (selectEl.disabled) return;
        cerrarTodosLosCombos(wrapper);
        cerrarCalendariosAbiertos();
        wrapper.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");

        const activo = menu.querySelector(".combo-custom-opcion.is-selected");
        activo?.scrollIntoView({ block: "nearest" });
    }

    function cerrarMenu() {
        wrapper.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
    }

    function sincronizar() {
        const opcionSeleccionada = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
        labelSpan.textContent = opcionSeleccionada ? opcionSeleccionada.textContent : "";
        btn.disabled = selectEl.disabled;
        wrapper.classList.toggle("is-disabled", selectEl.disabled);

        const valorActual = selectEl.value;
        menu.querySelectorAll(".combo-custom-opcion").forEach((itemBtn) => {
            const esActivo = itemBtn.dataset.value === valorActual;
            itemBtn.classList.toggle("is-selected", esActivo);
            itemBtn.setAttribute("aria-selected", String(esActivo));
        });
    }

    function reconstruirOpciones() {
        menu.innerHTML = "";

        Array.from(selectEl.options).forEach((opt) => {
            const li = document.createElement("li");
            li.setAttribute("role", "presentation");

            const itemBtn = document.createElement("button");
            itemBtn.type = "button";
            itemBtn.className = "combo-custom-opcion";
            itemBtn.setAttribute("role", "option");
            itemBtn.dataset.value = opt.value;

            const textoItem = document.createElement("span");
            textoItem.className = "combo-custom-opcion-texto";
            textoItem.textContent = opt.textContent;

            itemBtn.appendChild(textoItem);

            itemBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (selectEl.value !== opt.value) {
                    selectEl.value = opt.value;
                    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
                }
                sincronizar();
                cerrarMenu();
                btn.focus();
            });

            itemBtn.addEventListener("keydown", (e) => {
                const opciones = Array.from(menu.querySelectorAll(".combo-custom-opcion"));
                const idx = opciones.indexOf(itemBtn);
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    opciones[(idx + 1) % opciones.length]?.focus();
                } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    opciones[(idx - 1 + opciones.length) % opciones.length]?.focus();
                } else if (e.key === "Home") {
                    e.preventDefault();
                    opciones[0]?.focus();
                } else if (e.key === "End") {
                    e.preventDefault();
                    opciones[opciones.length - 1]?.focus();
                }
            });

            li.appendChild(itemBtn);
            menu.appendChild(li);
        });

        sincronizar();
    }

    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (wrapper.classList.contains("is-open")) {
            cerrarMenu();
        } else {
            abrirMenu();
        }
    });

    btn.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            abrirMenu();
            const opciones = Array.from(menu.querySelectorAll(".combo-custom-opcion"));
            const seleccionado = menu.querySelector(".combo-custom-opcion.is-selected");
            (seleccionado || opciones[0])?.focus();
        }
    });

    selectEl.addEventListener("change", sincronizar);
    selectEl.addEventListener("focus", () => {
        if (!selectEl.disabled) btn.focus();
    });

    const observer = new MutationObserver(() => {
        reconstruirOpciones();
    });
    observer.observe(selectEl, { childList: true, attributes: true, attributeFilter: ["disabled"] });

    reconstruirOpciones();

    const api = { sincronizar, reconstruirOpciones };
    instanciasCombo.set(selectEl, api);
    return api;
}
