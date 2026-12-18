const MODULOS_ADMIN = [
    { key: "asistencias", texto: "Asistencias", archivo: "asistencias.html" },
    { key: "ausencias",   texto: "Ausencias",   archivo: "ausencias.html" },
    { key: "pagos",       texto: "Pagos",       archivo: "pagos.html" },
    { key: "personal",    texto: "Personal",    archivo: "personal.html" },
    { key: "puestos",     texto: "Puestos",     archivo: "puestos.html" }
];

function normalizarVista(vista) {
    return (vista || "").replace(/^vista-/, "").trim().toLowerCase();
}

export function montarMasterAdmin({ vistaActiva = "asistencias", basePath = "." } = {}) {
    const headerSlot = document.getElementById("master-header");
    const footerSlot = document.getElementById("master-footer");
    const activaKey = normalizarVista(vistaActiva);
    const prefijo = basePath === "." ? "." : basePath.replace(/\/+$/, "");

    const navHtml = MODULOS_ADMIN
        .map((mod) => {
            const esActiva = mod.key === activaKey;
            return `
                <a href="${prefijo}/${mod.archivo}"
                   class="btn btn-sm admin-nav-btn ${esActiva ? "active" : ""}"
                   ${esActiva ? 'aria-current="page"' : ""}>
                    ${mod.texto}
                </a>
            `;
        })
        .join("");

    if (headerSlot) {
        headerSlot.innerHTML = `
            <header class="card shadow border-0 overflow-hidden mb-3 rounded-top-0">
                <div class="card-header admin-card-header">
                    <div class="d-flex align-items-center justify-content-center gap-2 admin-marca">
                        <img src="${prefijo}/../img/logoBellissimo.png" alt="Bellissimo Florería" class="logo-header flex-shrink-0">
                        <div class="text-start">
                            <div class="small text-muted lh-1">Hola,</div>
                            <h6 id="admin-nombre" class="fw-bold mb-0">Cargando...</h6>
                        </div>
                    </div>

                    <nav class="admin-nav" aria-label="Secciones de administración">
                        ${navHtml}
                    </nav>

                    <div class="text-center admin-reloj">
                        <div id="reloj-vivo" class="reloj-header lh-1">--:--</div>
                        <div id="fecha-actual" class="fecha-header text-muted mt-1"></div>
                    </div>
                </div>
            </header>
        `;
    }

    if (footerSlot) {
        const anioActual = new Date().getFullYear();
        footerSlot.innerHTML = `
            <footer class="text-center text-muted app-footer mt-4">
                &copy; ${anioActual} Bellissimo Florería
            </footer>

            <div class="admin-acciones d-flex flex-wrap align-items-center justify-content-center gap-2">
                <a href="${prefijo}/../registros.html" class="btn btn-sm btn-registrar-principal">
                    Ir al checador
                </a>
                <button id="btn-logout" type="button" class="btn btn-sm btn-registrar-principal">
                    Cerrar sesión
                </button>
            </div>
        `;
    }
}