export const MODULOS_ADMIN = [
    { key: "asistencias", texto: "Asistencias", archivo: "asistencias.html" },
    { key: "ausencias",   texto: "Ausencias",   archivo: "ausencias.html" },
    { key: "pagos",       texto: "Pagos",       archivo: "pagos.html" },
    { key: "personal",    texto: "Personal",    archivo: "personal.html" },
    { key: "puestos",     texto: "Puestos",     archivo: "puestos.html" }
];

export function montarHeader({
    contenedorId = "master-header",
    basePath = ".",
    navPath = ".",
    nombreId = "saludo-empleado",
    mostrarNav = false,
    vistaActiva = ""
} = {}) {
    const slot = document.getElementById(contenedorId);
    if (!slot) return;

    const prefijo = basePath.replace(/\/+$/, "");
    const prefijoNav = navPath.replace(/\/+$/, "");
    const activaKey = vistaActiva.replace(/^vista-/, "").trim().toLowerCase();

    const navHtml = mostrarNav
        ? `
            <nav class="app-nav" aria-label="Secciones de administración">
                ${MODULOS_ADMIN.map((mod) => {
                    const esActiva = mod.key === activaKey;
                    return `
                        <a href="${prefijoNav}/${mod.archivo}"
                           class="btn btn-sm app-nav-btn ${esActiva ? "active" : ""}"
                           ${esActiva ? 'aria-current="page"' : ""}>
                            ${mod.texto}
                        </a>
                    `;
                }).join("")}
            </nav>
        `
        : "";

    slot.innerHTML = `
        <div class="card-header app-card-header ${mostrarNav ? "con-nav" : ""}">
            <div class="d-flex align-items-center gap-2 app-marca overflow-hidden">
                <img src="${prefijo}/img/logoBellissimo.png" alt="Bellissimo Florería" class="logo-header flex-shrink-0">
                <div class="text-start overflow-hidden">
                    <div class="small text-muted lh-1">Hola,</div>
                    <h6 id="${nombreId}" class="fw-bold mb-0 text-truncate">Cargando...</h6>
                </div>
            </div>

            ${navHtml}

            <div class="text-end app-reloj flex-shrink-0">
                <div id="reloj-vivo" class="reloj-header lh-1">--:--</div>
                <div id="fecha-actual" class="fecha-header text-muted mt-1"></div>
            </div>
        </div>
    `;
}

export function montarFooter({
    contenedorId = "master-footer",
    incluirAccionesAdmin = false,
    basePath = ".."
} = {}) {
    const slot = document.getElementById(contenedorId);
    if (!slot) return;

    const prefijo = basePath.replace(/\/+$/, "");
    const anioActual = new Date().getFullYear();

    const accionesHtml = incluirAccionesAdmin
        ? `
            <div class="admin-acciones d-flex flex-wrap align-items-center justify-content-center gap-2">
                <a href="${prefijo}/registros.html" class="btn btn-sm btn-registrar-principal py-2 px-3">
                    Ir al checador
                </a>
                <button id="btn-logout" type="button" class="btn btn-sm btn-registrar-principal py-2 px-3">
                    Cerrar sesión
                </button>
            </div>
        `
        : "";

    slot.innerHTML = `
        ${accionesHtml}
        <footer class="text-center text-muted app-footer">
            &copy; ${anioActual} Bellissimo Florería
        </footer>
    `;
}