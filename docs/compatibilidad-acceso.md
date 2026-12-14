# Acceso desde equipos antiguos

La compilación apunta a Chrome/Edge 109, Firefox 115 y Safari 16.4. Esto amplía
la compatibilidad del código; no sustituye los certificados o funciones de red
del sistema operativo ni garantiza el funcionamiento en cualquier navegador antiguo.

Para revisar un equipo, abrir `/compatibilidad.html`. La página no requiere sesión:
muestra navegador, disponibilidad de almacenamiento, conexión y diferencia entre
el reloj local y el del servidor. También contrasta la conexión directa al servicio
de acceso con la conexión compatible. «Actualizar caché de SIGEM» elimina solamente
la caché y el registro del service worker de esta aplicación; conserva credenciales
y abre `/?access=1&compat=1`, sin registrar nuevamente el service worker.

Windows 7/8/8.1 y el enlace con `compat=1` utilizan una conexión del mismo origen
para Auth y las RPC que usa el navegador. El servidor se conecta al proveedor con
HTTPS. Se conserva la URL original del cliente y su clave de almacenamiento para
no cambiar las sesiones guardadas. No se utilizan claves secretas ni de servicio:
solo la clave pública configurada y el token del usuario. Las rutas y métodos están
limitados explícitamente; quedan bloqueados administración de identidades, tablas,
RPC arbitrarias, redirecciones externas y peticiones de otros orígenes. Los datos
de acceso y las respuestas no se registran ni se almacenan en caché.

La sesión descarta respuestas anteriores al último inicio o cambio de usuario.
La verificación vigente controla el indicador de carga: una consulta anterior no
puede mostrar «Acceso pendiente» mientras una más reciente continúa en curso.
Los errores transitorios de permisos se reintentan; una sesión ya verificada del
mismo usuario conserva su contexto visual durante una falla de red. Un rechazo
de autorización sí elimina ese contexto. Las API siguen comprobando identidad,
permisos y ámbito en cada petición. Cerrar sesión afecta solo la sesión del equipo.

El service worker no intercepta API, peticiones autenticadas ni servicios externos.
Una petición de JavaScript fallida nunca recibe HTML de la caché como sustituto.

Verificación: pruebas de caché, simulación de respuestas de sesión fuera de orden,
interrupciones de red, cambio de identidad, revocación de permisos y cierre local.
La confirmación del equipo físico de Secretaría debe realizarse en ese equipo.
