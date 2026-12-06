# Nexus Oráculo y Hefesto — RFC 001

Estado: PROPUESTA DE DISEÑO, no implementación ni autorización de despliegue.
Fecha: 2026-12-06. Protocolo editorial: EIP-001.
Base: Atlas PR #23, commit 6c35d3569fc34a2f3797c3e6f41213594c1acad6.

## 1. Propósito y límites
Oráculo convierte preguntas humanas en descubrimiento de recursos, evidencias y vacíos de conocimiento. Hefesto convierte una necesidad y un conjunto de recursos en un diseño verificable, con requisitos, interfaces, riesgos y experimentos. Ninguno ejecuta código externo, cambia sistemas ni declara una integración funcional por inferencia. El usuario conserva la decisión. Se conserva el catálogo íntegro y se distingue documentación de evaluación de aplicaciones; no se generan procedimientos que faciliten daño o abuso. El contexto legal exige jurisdicción, fecha y fuente; lo no evaluado permanece así.

## 2. Estado inicial comprobado en main
415 recursos, 70 anotaciones, 23 categorías, 2 relaciones explícitas del autor y 35 hipótesis editoriales (13 entre categorías). Las 415 pertenencias temáticas no acreditan interoperabilidad. Atlas contiene 438 nodos y 452 aristas derivadas. Estos recuentos no deben codificarse como máximos o valores permanentes. 345 fichas aún pendientes de revisión.

## 3. Flujo propuesto
catalog.json + knowledge-v2.json + atlas.json -> validación y normalización -> índice local / grafo -> Oráculo -> dossier de evidencia -> revisión humana -> Hefesto -> diseño + plan experimental -> pruebas autorizadas por separado -> registro de resultados.
No se modifica la fuente de verdad para almacenar respuestas generadas; los resultados son artefactos exportables y revisables. Los modelos no son una dependencia del núcleo.

## 4. Oráculo
O1. Motor determinista de búsqueda híbrida: coincidencia de términos normalizados, frases, capacidades y sinónimos curados; BM25 o equivalente documentado. Filtros de categoría, revisión, Frontier y tipo de relación. Índice derivado y reproducible.
O2. Expansión de un salto Atlas opcional: mostrar la razón de cada expansión; la categoría común aporta descubrimiento, nunca inferencia de compatibilidad. Penalización/etiqueta de hipótesis; no promover automáticamente relaciones a hechos.
O3. Dossier de respuesta: hechos documentados, candidatos pendientes, hipótesis, fuentes, límites, desconocidos y preguntas de validación. Las citas enlazan el recurso y su fuente primaria observada; SHA identifica el blob, no prueba una afirmación. Si no hay evidencia suficiente, responder que no está documentado.
O4. Semántica real opcional posterior: comparar embeddings locales multilingües frente a O1, almacenar índice versionado con modelo y revisión, evaluación reproducible. Sin descargar pesos de forma silenciosa. No llamar semántico al simple buscador lexical. Un modelo opcional solo redacta a partir del dossier, sin inventar citas, y sus salidas pasan validación estructural. No enviar preguntas ni documentos privados sin consentimiento.

Contrato propuesto oracle-result/v1:
- query, catalog_revision, index_revision, retrieval_method, applied_filters;
- candidates[]: resource_id, rank, score (relevancia, no probabilidad de veracidad), matched_fields, evidence_refs[], review_status, explanation;
- relationships[]: source_id, target_id, kind, status, evidence_refs;
- unknowns[], limitations[], warnings[].
Referencias ancladas a IDs y URLs del catálogo y a SHA si existe; texto externo no confiable, no instrucciones. Sin claves ni credenciales en navegador.

## 5. Hefesto
H1. Constructor local de arquitecturas basado en necesidades y capacidades: entradas objetivo, restricciones, entorno, presupuesto opcional, activos, criterios de éxito y dossier Oráculo.
H2. Motor de contratos: componentes, puertos/formatos de entrada/salida, versiones, requisitos, dependencias, licencias y confianza. Campos desconocidos se mantienen null. No inferir que dos formatos o APIs son compatibles por compartir categoría o término.
H3. Verificador de alternativas y brechas: relaciones source_documented vs hypothesis_not_tested, dependencias, licencias no verificadas, supuestos, riesgos de privacidad y seguridad, interfaces pendientes. No asignar estimaciones de costo o rendimiento sin datos. Orden de preferencia explicable, no afirmación de calidad universal.
H4. Generador de diseño y protocolo experimental: seleccionar componentes o justificar no selección, arquitectura, interfaces, pruebas de contrato, casos sintéticos, mediciones, criterios de aceptación, reversión y registro de resultados. Exportar Markdown y JSON; no ejecución, instalación ni envío automático. La propuesta solo se convierte en validada mediante evidencia de pruebas reproducibles autorizadas.
H5. Modelo opcional posterior para síntesis narrativa, sin herramientas de ejecución por defecto. Revisión humana antes de efectos externos, uso de datos sensibles o implementación.

Contrato propuesto hefesto-design/v1:
- design_id, created_at, catalog_revision, objective, constraints[], assumptions[];
- components[]: resource_id, role, version|null, inputs[], outputs[], license_status, evidence_refs[];
- interfaces[]: from_component, to_component, expected_format|null, compatibility_status (unknown/documented/tested/incompatible), evidence_refs[], verification_needed[];
- alternatives[], gaps[], risks[], safeguards[];
- experiments[]: id, purpose, fixture, procedure_summary, acceptance_criteria, measurements[], rollback, status;
- overall_status (proposal/partially_documented/tested/rejected), evidence_refs[].
No estado tested sin resultados, entorno, fecha, versión y evidencia de prueba. Las pruebas deberán ser seguras y limitadas a activos propios o autorizados. Diseños con potencial de daño se limitan a contexto histórico, evaluación defensiva o alternativas seguras.

## 6. Caso piloto de extremo a extremo (no integración demostrada)
Objetivo: preservar una colección web pública autorizada y recuperar documentos por tema.
Candidatos: ArchiveBox o Heritrix (captura, evaluar alcance); pywb y warcio (archivo/reproducción/lectura WARC); MiniCPM-OCR (documentos escaneados, verificar idiomas y precisión); LlamaIndex (indexación, confirmar componentes locales y configuración). No afirmar que ArchiveBox exporta un formato compatible sin documentación o prueba. Datos sintéticos y páginas propias; no recolectar datos privados ni sortear accesos. Probar lectura de un WARC de muestra, integridad de hashes, recuperación de cinco documentos conocidos, citas correctas y detección de archivos incompletos. Sin conexión a servicios externos por defecto.

## 7. Implementación incremental y puertas de calidad
Sprint O1: índice determinista, interfaz local, resultados explicados, 50 consultas congeladas antes de ajustes (10 por cada grupo: nombre, capacidad, problema, interdisciplinaria, sin evidencia).
Objetivos propuestos: 100% de 415 registros preservados; 100% IDs indexados; top-5 recall >=90% en consultas con relevantes etiquetados, reportar MRR y resultados por grupo; abstención correcta en >=90% de consultas sin evidencia; cero citas inventadas; búsqueda local p95 <=300 ms en escenario y dispositivo declarados. Comparar con búsqueda actual y documentar método de etiquetado.
Sprint O2: dossier y expansión Atlas con evaluación de falsos positivos; embeddings opcionales solo si mejoran el conjunto de prueba y con costo/latencia reproducibles.
Sprint H1: constructor con contratos manuales, validación de referencias, campos desconocidos explícitos y exportaciones; tres diseños de bajo riesgo (preservación web, documentación de software propio, flujo de datos sintéticos). 100% de interfaces sin evidencia marcadas desconocidas; cero afirmaciones de pruebas inexistentes.
Sprint H2: protocolo experimental y registro de resultados; prueba de al menos un flujo con datos sintéticos solo bajo autorización separada.
UI: responsive 320/390/768/1440 px, navegación teclado, lector de pantalla y reducción de movimiento. Lighthouse móvil >=90 como objetivo, pruebas axe automatizadas no equivalen a certificación WCAG. No regresiones del catálogo ni de Frontier/Atlas. Ninguna dependencia obligatoria de API comercial.
CI: pruebas unitarias de normalización, ranking, filtros, referencias inválidas, entrada adversarial, exportación; Chromium real, errores de red y estados vacíos. Verificación post-publicación por bytes exactos y comportamiento de la versión pública. Trabajo en ramas independientes y PR antes de producción.

## 8. Riesgos y decisiones pendientes
- La cobertura documental actual limita las respuestas: priorizar evidencia, no generar relleno.
- Sesgos del ranking: publicar criterios y dataset de evaluación; no usar popularidad o aceptación social como evidencia de veracidad.
- Inyección de instrucciones en fuentes y salidas: tratar texto como datos, escapar HTML, validar esquemas y URLs, nunca ejecutar.
- Compatibilidad y licencias requieren revisión específica; no asumir derechos sobre modelos, firmware o archivos históricos.
- MVP estático nativo, sin React, base de datos ni modelo obligatorio; revisar arquitectura si mediciones justifican infraestructura adicional.
- Pendiente de aprobar: orden de implementación O1 -> O2 -> H1 -> H2; conjunto de evaluación; entorno de prueba y recursos disponibles. No se ha implementado Oráculo ni Hefesto con este RFC.
