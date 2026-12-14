/* Guarda en la base lo que se carga en la pagina: las marcas del biometrico y
   la foto del horario que decia la planilla ese dia.

   La clave de abajo es publica a proposito: solo permite AGREGAR filas.
   No puede leer, modificar ni borrar nada de lo que ya esta guardado. */
(function () {
  'use strict';

  const URL_BASE = 'https://fofzqhxrqcdvckxqkoun.supabase.co/rest/v1';
  const CLAVE = 'sb_publishable_8KGGiy-HhUs0IO85RrVrVg_JAb3eX6d';
  const LOTE = 500;

  function cabeceras(resolucion) {
    return {
      'apikey': CLAVE,
      'Authorization': 'Bearer ' + CLAVE,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal,resolution=' + resolucion,
    };
  }

  // Manda las filas en lotes. 'ignore' no toca lo ya guardado, 'merge' lo actualiza.
  async function mandar(tabla, filas, resolucion) {
    let n = 0;
    for (let i = 0; i < filas.length; i += LOTE) {
      const lote = filas.slice(i, i + LOTE);
      const r = await fetch(URL_BASE + '/' + tabla, {
        method: 'POST',
        headers: cabeceras(resolucion === 'merge' ? 'merge-duplicates' : 'ignore-duplicates'),
        body: JSON.stringify(lote),
      });
      if (!r.ok) throw new Error(tabla + ': ' + r.status + ' ' + (await r.text()).slice(0, 300));
      n += lote.length;
    }
    return n;
  }

  // ---- las marcas del biometrico, tal cual salen del archivo ----
  async function guardarMarcaciones(bio, pagina) {
    // combinar() puede haber unido varios archivos en una sola carga.
    const nombres = bio.archivos || [bio.archivo];
    const procedencia = nombres.join(' | ');
    await mandar('cargas', nombres.map((a) => ({
      archivo: a,
      corte_fecha: bio.corte ? bio.corte.fecha : null,
      corte_hora: bio.corte ? bio.corte.hora : null,
      pagina: pagina || null,
    })), 'ignore');

    const filas = [];
    for (const id of Object.keys(bio.empleados)) {
      const e = bio.empleados[id];
      for (const fecha of Object.keys(e.dias)) {
        for (const hora of e.dias[fecha].marcas) {
          filas.push({
            id_biometrico: String(id),
            nombre_biometrico: e.nombre || null,
            fecha: fecha,
            hora: hora,
            archivo: procedencia,
          });
        }
      }
    }
    const n = await mandar('marcaciones', filas, 'ignore');
    return { marcas: n, empleados: Object.keys(bio.empleados).length };
  }

  // ---- la foto del horario planificado de una semana ----
  async function guardarTurnos(clave, bloque, fechas, idx) {
    const filas = [];
    for (const fila of bloque.filas) {
      const id = idx ? idx.get(window.LIB.norm(fila.nombre)) : null;
      fila.celdas.forEach((prog, i) => {
        if (!prog || prog.tipo === 'vacio') return;
        filas.push({
          area: clave,
          fecha: fechas[i],
          nombre_planilla: fila.nombre,
          id_biometrico: (id === undefined || id === null) ? null : String(id),
          tipo: prog.tipo,
          entrada: prog.entrada || null,
          salida: prog.salida || null,
          etiqueta: prog.etiqueta || null,
          cortado: !!prog.cortado,
          pestana: bloque.pestana || null,
        });
      });
    }
    if (!filas.length) return 0;
    return mandar('turnos', filas, 'merge');
  }

  window.GUARDAR = { marcaciones: guardarMarcaciones, turnos: guardarTurnos };
})();
