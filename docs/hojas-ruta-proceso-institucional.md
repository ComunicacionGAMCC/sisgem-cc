# Flujo institucional de hojas de ruta

Especificación de trabajo basada en la explicación del GAMCC del 9 de diciembre
de 2026. No constituye un RE-SABS ni una certificación de cumplimiento normativo.

## Reglas institucionales solicitadas

- Solo las dos secretarias habilitadas registran hojas de ruta y generan códigos.
  Las unidades solicitantes preparan su carpeta y consultan su avance.
- Dos puntos de registro: Secretaría del Secretario Municipal/RPA y Secretaría
  General de Gabinete/Alcaldía. Debe identificarse la oficina receptora real.
- Registrar unidad solicitante con identificador de catálogo; el nombre libre
  del remitente no permite asignar acceso de seguimiento de forma segura.
- Generación de código único e impresión de hoja física para sellos y firmas.
- La unidad destinataria confirma recepción física antes de gestionar o derivar.
- Cada movimiento registra origen, destino, instrucción, fecha, usuario y recepción.
- La unidad solicitante conserva consulta durante todo el recorrido; no adquiere
  permisos de gestión de los documentos que están en otra unidad.
- Mantener tipos existentes: solicitudes externas, audiencias y comunicaciones
  internas. No convertir automáticamente todos los trámites en contrataciones.

## Ejemplo: mantenimiento de equipos fotográficos

| Paso | Responsable funcional | Registro o respaldo |
| --- | --- | --- |
| Preparación de necesidad | Comunicación | Objeto, especificaciones/TDR y carpeta |
| Certificación presupuestaria | Finanzas | Número, fecha y documento de certificación |
| Registro de solicitud de inicio | Secretaria del Secretario Municipal/RPA | Unidad solicitante, destinatario, antecedentes y código HR |
| Revisión y remisión | Secretario Municipal/RPA | Instrucción a Contrataciones |
| Preparación administrativa | Contrataciones | Documentos y modalidad aplicable, sujetos a revisión |
| Autorización de inicio | RPA o RPC competente | Acto de autorización y respaldo |
| Tramitación de contratación | Contrataciones y participantes competentes | Actos que correspondan a la modalidad |
| Formalización | Contrataciones/Jurídica según corresponda | Contrato, orden de servicio u orden de compra |
| Ejecución y recepción | Proveedor, unidad solicitante y responsable/comisión de recepción | Acta de recepción o informe de conformidad |
| Solicitud de pago | Unidad solicitante, registrada por Secretaría de Gabinete | Solicitud dirigida a Alcaldía y relación con contratación |
| Tramitación financiera | Finanzas | Comprobante de pago, referencia SIGEP o cheque y fecha |
| Cierre del seguimiento | Unidad competente | Constancia de pago y archivo |

La preparación presupuestaria es antecedente del registro HR en el ejemplo
explicado. No crear una hoja automáticamente por cada documento o derivación.
El pago debe distinguirse de la cancelación/anulación del proceso de contratación.
No identificar un trámite como pagado por el solo hecho de haber sido derivado
a Finanzas ni por la emisión de una orden de compra o servicio.

## Dos dimensiones del estado

El estado de circulación (`recibido`, `derivado`, `en_proceso`, `observado`,
`finalizado`, `archivado`) describe la custodia documental. No equivale a una
autorización de contratación, adjudicación, conformidad o pago.

El expediente de contratación requiere hitos separados, con respaldo y actor
competente. Una derivación por sí sola no acredita que se cumplió un hito.
Observaciones, subsanaciones y retornos conservan el historial; no borran pasos.

## Modelo de datos previsto

- Expediente: unidad solicitante, oficina de registro, usuario registrador,
  asunto y referencias presupuestarias/documentales.
- Relación con el proceso de contratación existente en SIGEM para no mantener
  dos modalidades o estados contradictorios.
- Solicitud de pago con nuevo código HR, asociada al expediente de contratación
  y a su hoja de origen. Decisión confirmada por el usuario.
- Evidencias por hito, responsables por rol/unidad y acceso de lectura de la
  unidad solicitante independiente de la custodia actual.
- Permiso exclusivo de registro asignado a las dos cuentas confirmadas, sin
  excepción implícita por ser administrador. Aplicar controles de servidor.
- Los expedientes existentes requieren incorporación explícita de la unidad
  solicitante; no inferirla por coincidencias de texto del remitente.

## Confirmaciones pendientes para activar el flujo

1. Crear y vincular la cuenta de Tania Zupayave cuando se disponga de su correo.
   Clairol Lia Paiva ya está identificada por su ID de cuenta y su ámbito SG.
2. Contrastar requisitos, competencia y documentos por modalidad con el RE-SABS
   y las delegaciones vigentes del GAMCC antes de imponer rutas obligatorias.

## Implementación de seguimiento documental

Las tablas `hojas_ruta_registradores` y `hojas_ruta_procesos` separan las oficinas
de registro, la unidad solicitante y los vínculos con contratación y pago.
Los trámites previos a esta ampliación continúan con su flujo documental general;
no se asignan unidades solicitantes o etapas retrospectivas por inferencia.

Las etapas registran evidencia documental: no firman, adjudican ni autorizan
operaciones en nombre de una autoridad. Los actos administrativos se respaldan
con su número, fecha y referencia; los archivos pueden incorporarse en Adjuntos.
El enlace con Contrataciones mantiene la modalidad en el módulo responsable,
sin recalcular umbrales monetarios en la hoja de ruta.

Gabinete se configuró con la cuenta existente de Clairol y RPA queda sin usuario
hasta crear la cuenta individual de Tania. Para vincularla después:

1. Crear la cuenta desde Usuarios, con rol de Secretaría y ámbito Secretaría Municipal.
2. Ejecutar `tsx scripts/assign-route-registrar.ts rpa correo-real-de-tania`.

El script valida cuenta activa, ámbito y permiso de registro. No crea credenciales,
no permite reemplazar otra cuenta ya asignada y deja auditoría de la vinculación.

## Referencias consultadas

- Ley 1178 y DS 0181 (NB-SABS). Artículos 34 a 39: RPA, unidad solicitante,
  unidad administrativa, Jurídica y recepción/conformidad.
  https://www.gacetaoficialdebolivia.gob.bo/normas/verGratis_gob/27581
- Compilación NB-SABS 2025 publicada por el MEFP:
  https://www.economiayfinanzas.gob.bo/sites/default/files/2025-10/TEXTO_COMPILADO_2025_NB-SABS.pdf

No fijar umbrales monetarios ni rutas universales con esta especificación: la
normativa, sus modificaciones y el reglamento específico deben verificarse para
cada modalidad. La responsabilidad se vincula al cargo/delegación, no al nombre
de quien lo ocupa actualmente.
