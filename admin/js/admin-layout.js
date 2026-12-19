import { montarHeader, montarFooter } from "../../js/layout.js";

export function montarMasterAdmin({ vistaActiva = "asistencias", basePath = "." } = {}) {
    const raiz = basePath === "." ? ".." : `${basePath.replace(/\/+$/, "")}/..`;

    montarHeader({
        contenedorId: "master-header",
        basePath: raiz,
        nombreId: "admin-nombre",
        mostrarNav: true,
        vistaActiva
    });

    montarFooter({
        contenedorId: "master-footer",
        incluirAccionesAdmin: true,
        basePath: raiz
    });
}