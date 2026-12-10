# Hojas de ruta: registro único

Decisión del GAMCC: toda solicitud recibida en Secretaría se registra con el mismo
formulario y código HR, y se deriva al área que corresponda. No existen categorías
visibles de pago, contratación, trámite general, audiencia o solicitud externa.

## Registro y circulación

- Registro exclusivo por las dos secretarias habilitadas en `hojas_ruta_registradores`.
- Clairol Lia Paiva está vinculada a Gabinete/Secretaría General. Tania Zupayave
  queda pendiente de cuenta individual en Secretaría Municipal/RPA.
- Asunto compacto y destinatario fijo: JOHAN BERGEN FRIESEN ALCALDE MUNICIPAL.
- Remitentes sugeridos desde el personal activo de RR. HH.; se conserva la escritura
  manual para remitentes que no pertenezcan a la planilla.
- La información adicional se muestra abierta al iniciar el registro.
- Sin carga de archivos ni pestaña Documentos en esta etapa; el servidor rechaza altas de adjuntos.
- Unidad solicitante opcional para conservar consulta de la unidad de origen.
- Relación opcional con otra hoja de ruta; no exige certificación, conformidad
  ni una categoría de pago para registrar la nueva solicitud.
- Registro interno por defecto.
- No se inventan fechas límite por prioridad: los plazos se registran cuando corresponda.
- Secretaría revisa e instruye la primera derivación al área pertinente.
- El destino se elige buscando una dirección o unidad. Se puede indicar una persona
  activa de esa unidad, o la recepción institucional cuando no hay personal cargado.
- La unidad destinataria confirma la recepción física antes de gestionar o derivar.
  Se distinguen el destinatario previsto y el usuario que realmente confirmó.
- Instrucciones: PROCEDER, EMITIR INFORME, SEGUIR TRÁMITE u OTRO con detalle.
- Recepciones, instrucciones, actuaciones, observaciones, cierre, archivo y
  reapertura conservan usuario, unidad y fecha en el historial.
- Las hojas no imponen etapas de contratación ni de pago. El módulo de
  Contrataciones mantiene los datos propios de sus procesos.

## Invitaciones y audiencias

Se registran como actividades en Agenda institucional. El formulario incluye un
acceso a Agenda para las secretarias con permiso; abrirlo no genera una hoja HR.

## Consulta para un dirigente, beneficiario o interesado

Secretaría abre el expediente y genera un código de consulta independiente del
número HR. Se puede copiar y entregar al interesado para usar el portal ciudadano.

- El código se genera aleatoriamente, se guarda solo su hash y requiere una
  habilitación explícita de Secretaría; no se publica por registrar una hoja.
- La consulta muestra número HR, unidad actual, estado y fecha de actualización.
- No expone asunto, remitente, notas, nombres de funcionarios, montos o adjuntos.
- Renovar el código invalida el anterior; retirar el acceso impide nuevas consultas.
- Emisión, renovación y retiro dejan auditoría. Las respuestas no se almacenan en caché.
- Los códigos ciudadanos de registros históricos siguen las reglas previas;
  el nuevo registro unificado siempre utiliza la política interna.

## Compatibilidad y configuración

Los campos de etapas y categorías anteriores se conservan en la base por
compatibilidad histórica. No se muestran ni bloquean el registro, derivación o
cierre en el flujo unificado. No se borran registros existentes.

Después de crear la cuenta de Tania desde Usuarios, con rol de Secretaría y ámbito
Secretaría Municipal, se vincula mediante:

`tsx scripts/assign-route-registrar.ts rpa correo-real-de-tania`

El comando verifica cuenta activa, ámbito y permiso de registro. No crea
credenciales y no reemplaza otra cuenta previamente asignada.
