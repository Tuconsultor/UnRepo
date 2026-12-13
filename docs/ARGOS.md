# Argos · Revisión del catálogo de UnRepo Nexus

Corte del 13 de diciembre de 2026. La base de comparación es `dd1fa23b` en [main](https://github.com/Tuconsultor/UnRepo/tree/dd1fa23b3f558a36b5ab6b0ba680a7089214b9a3). Los resultados corresponden a la propuesta de cambio. La publicación tiene su propia comprobación.

## Cobertura y criterio

| Indicador | Antes | Propuesta |
|---|---:|---:|
| Fichas y categorías | 470 y 23 | 470 y 23 |
| Nivel individual | 195 | 470 |
| Nivel estimado por categoría | 220 | 0 |
| Sin nivel | 55 | 0 |
| Revisión documental en Frontier | 110 | 468 |
| Revisión pendiente | 360 | 2 |

Las 470 fichas tienen descripción, nivel orientativo, ejemplo individual y precaución. Un ejemplo ilustra una finalidad posible. Los niveles reflejan la dificultad de explorar ese uso. Una revisión documental se limita a la versión o página citada. No certifica seguridad, disponibilidad, calidad, resultado ni permiso para reutilizar materiales.

| Fuente principal | Fichas | Qué respalda |
|---|---:|---|
| Documento versionado | 351 | Documento de GitHub identificado con commit y huella del archivo. |
| Página del editor | 94 | Presentación, aviso, perfil o ficha del responsable. Consúltese el alcance de cada fuente. |
| Referencia indirecta | 23 | Índice, texto recuperado o fuente secundaria. Hay que contrastar el contenido en el destino original. |
| Contenido pendiente | 2 | La evidencia disponible solo acredita el bloqueo o el título. |

Hay 531 citas en las anotaciones. Las 414 versionadas incluyen las versiones históricas y las nuevas comprobaciones. Las 117 referencias web conservan URL, fecha y alcance. Pueden cambiar y no cuentan con una huella de archivo Git. Las fuentes adicionales no crean fichas.

## Pendientes concretos

- **Google One Tools.** GitHub muestra el aviso de deshabilitación. Falta una publicación verificable y autorizada del autor que respalde la descripción de la utilidad.
- **Awesome OSINT MCP Servers.** Start.me muestra el título y el nombre de Soxoj. Falta una vista accesible del contenido de esa colección para contrastar su alcance.
- **OpenFilm.** El destino devolvió 404. Solo se conserva la referencia indexada con aviso visible. No se declara una baja definitiva.
- **Derechos de uso.** Hay 107 fichas con dudas expresas, 90 de sitios web y 17 de GitHub. Es un conteo de campos con reservas explícitas, no una evaluación jurídica de las demás fichas. Se distingue entre el software, el servicio, los datos, el contenido de terceros y los pesos de modelos cuando la fuente permite hacerlo.

En **Frontier** se puede filtrar por **Revisión documental → Pendientes**, **Fuente principal → Referencia indirecta** o **Condiciones de uso → Por confirmar**. Los filtros se combinan. Conviene limpiarlos al cambiar de criterio. Las cifras de los tres grupos se superponen.

## Conservación y cambios

- Se preservan los 470 identificadores de favoritos y su orden. El validador compara una huella de la lista completa. Solo debe cambiar cuando se reanuden las altas con un inventario revisado. La lista de descubrimiento se mantiene congelada.
- Se corrigen cinco destinos de salida. VoltAgent, OpenFuse, 0security y Cal.diy usan sus rutas actuales. Se corrige el identificador del video de Karpathy. Copiar, visitar y guardar respetan la diferencia entre destino e identificador.
- Las 70 citas que seguían ramas pasan a versiones concretas. En las 16 que habían cambiado se conservan los documentos anteriores y se registra un nuevo contraste del propósito declarado. Atlas mantiene sus fuentes originales, diez relaciones documentadas y 39 hipótesis. No se ha probado la interoperabilidad.
- Se separa la fecha de consulta de GitHub de la revisión editorial. Una consulta fallida no se presenta como una comprobación reciente. El informe antiguo de Intelligence Lab se identifica como histórico.
- La paginación se detiene con cero o un resultado y al agotarse el listado. Oráculo evita ponderar dos veces la misma descripción. Se mantienen intactas las 50 consultas de evaluación. Las métricas sobre ese conjunto conocido no predicen todas las búsquedas.

## Seguimiento semanal

La tarea programada comprueba en modo de solo lectura el catálogo y la caché diaria. Genera un resumen y un JSON de las 470 fichas con cinco prioridades y motivos. La actualización de la caché y las comprobaciones de accesibilidad son procesos separados. La revisión local no vuelve a visitar todos los enlaces.

Los ocho lotes anteriores sin resultados no permiten atribuir el fallo a una causa concreta. La generación externa de borradores queda disponible bajo solicitud manual para proyectos ya catalogados. Los errores exponen categorías y códigos acotados. El lote se detiene si no genera ningún resultado. Los borradores requieren revisión humana. La publicación individual requiere marcar la opción correspondiente en la ejecución manual.

## Reproducción desde la raíz del repositorio

```sh
python scripts/validate_nexus.py
python scripts/validate_catalog.py
node scripts/evaluate_oraculo.cjs
python -m unittest discover -s janus-worker -p 'test_*.py'
node janus-worker/test_ui.cjs
python scripts/weekly_catalog_review.py
```

La prueba del lote de cinco usa respuestas simuladas. El informe semanal se crea con el catálogo real en `artifacts/catalog-review/`. Las pruebas de Chromium y Lighthouse se conservan en las ejecuciones de GitHub Actions. Para validar producción después de una integración hay que comprobar la paridad de los archivos y repetir las pruebas con la versión pública.
