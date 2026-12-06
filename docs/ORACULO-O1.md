# Oráculo O1 — Implementación y evaluación reproducible

Estado: candidato a revisión; no publicado. Referencia: RFC 001 (PR #24).
Motor determinista, ejecutado en el navegador y Node.js; sin modelo ni API obligatoria.
Entradas: catalog.json, knowledge-v2.json, atlas.json. Se preservan por completo.
Normalización Unicode, palabras funcionales, reducción morfológica sencilla, sinónimos curados, puntuación ponderada por campo y frecuencia inversa de documento (IDF). El nombre exacto recibe prioridad. Expansión Atlas opcional de un salto, desde tres semillas; no expande pertenencia temática. Las relaciones no probadas conservan su etiqueta.
Dossier JSON: versión, consulta, revisión del catálogo, método, filtros, candidatos ordenados, puntuación léxica, campos coincidentes, estado documental, referencias y SHA de blob, límites, relaciones y términos desconocidos. El valor de puntuación no es probabilidad de veracidad. No se genera respuesta factual automática.
El estado de evidencia insuficiente es una heurística conservadora de coincidencia, no una evaluación de verdad ni entailment; puede abstenerse aun con candidatos relevantes. Las fichas pendientes no reciben citas primarias inventadas.

## Reproducción
Desde la raíz del repositorio, con Node.js 22:
    node scripts/evaluate_oraculo.cjs
El informe artifacts/oraculo/evaluation.json registra 50 consultas, IDs esperados, resultados y métricas por grupo. La batería se congeló antes de escribir el motor; son etiquetas editoriales mínimas no exhaustivas, no una evaluación ciega ni independiente. Los 40 casos positivos contienen 55 referencias esperadas; los 10 restantes evalúan abstención. Recall@5 es micro-promedio de referencias esperadas recuperadas; MRR es la media de recíprocos del primer acierto en 40 consultas positivas. Se informa p95 del ranking local caliente en el entorno Node declarado, no el tiempo de descarga o renderizado. Puertas: recall >= 90%, abstención >= 90%, p95 <= 300 ms. El informe de Chromium compara la búsqueda previa de la portada (results() con filtros por defecto y orden de catálogo). El reporte completo queda como artefacto de CI. No afirmar resultados hasta consultar la ejecución real.
El smoke test existente verifica búsqueda, filtros, evidencia, exportación, abstención, fallo de carga y ausencia de solicitudes externas en la página Oráculo, así como cuatro tamaños de pantalla. El despliegue comprueba paridad de cuatro archivos nuevos.

## Pendientes
Evaluación independiente con consultas nuevas y revisores; análisis de abstenciones en consultas positivas; auditoría de accesibilidad manual y evaluación de latencia móvil. Semántica basada en embeddings, razonamiento de afirmaciones y generación de respuestas quedan fuera de O1. El RFC prevé implementarlas solo si pruebas comparativas justifican su incorporación. Hefesto consumirá el dossier cuando se apruebe su diseño; no instala herramientas ni ejecuta experimentos automáticamente.
