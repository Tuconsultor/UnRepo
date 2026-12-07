# Hefesto H1 — Taller de propuestas de arquitectura
Estado: candidato a revisión, no publicado. Referencia: RFC 001, PR #24.
## Alcance
Constructor manual local: objetivo, restricciones, supuestos, entorno, presupuesto opcional, criterios de aceptación, componentes del catálogo, roles, entradas y salidas propuestas, interfaces dirigidas y alternativas. Importa un dossier Oráculo v1 como lista de candidatos, descarta afirmaciones y referencias del archivo y recupera evidencia del catálogo local. No confía en una revisión externa ni convierte relevancia en compatibilidad.
Cada diseño se exporta en JSON (hefesto-design/v1) y Markdown. El JSON registra procedencia documental, versiones desconocidas, licencias declaradas pero no verificadas, brechas y salvaguardas. Las interfaces se mantienen desconocidas aunque Atlas tenga relaciones explícitas o hipótesis; ningún dato importado puede convertirlas en probadas. No se estiman costos ni rendimiento. No se ejecutan, instalan ni descargan herramientas; no hay API obligatoria. No se almacenan consultas en servidor.
## Reproducción
Con Node.js 22, desde raíz: node scripts/evaluate_hefesto.cjs
El informe artifacts/hefesto/evaluation.json registra tres ejemplos, componentes, interfaces y brechas. Las pruebas incluyen importación de una respuesta real del motor Oráculo, referencias falsas, IDs desconocidos, duplicados, interfaces inválidas, intento de elevar estado de compatibilidad y salida Markdown escapada. Chromium verifica los tres ejemplos, importación local, edición, descarga JSON/Markdown, ausencia de solicitudes externas durante la prueba, cuatro anchuras y fallo de carga.
## Tres propuestas de bajo riesgo
1. Preservación web autorizada: Heritrix, warcio, pywb; ArchiveBox como alternativa.
2. Documentación de software propio: Spec Kit, DeepWiki-Open y LlamaIndex.
3. Extracción de datos sintéticos: MiniCPM-OCR, Unstract y PostgreSQL.
Son ejemplos editoriales, no integraciones funcionales probadas. No contienen procedimientos de intrusión ni de ejecución automática. Las interfaces y los formatos son propuestas.
## Pendiente
CI, revisión de navegador y autorización previa a publicación. Evaluación manual de accesibilidad. H2 (generador de protocolo experimental y registro de evidencia) pendiente, sin automatizar ejecución. Versiones, licencias y compatibilidad requieren comprobación específica. El constructor no es un LLM ni un optimizador de arquitecturas; la selección es humana. No sustituye juicio técnico o legal.
