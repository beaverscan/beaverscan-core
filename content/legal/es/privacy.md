# Politica de Privacidad

Ultima actualizacion: 2026-06-03

[[TODO: Insertar nombre legal o nombre comercial del responsable del tratamiento antes de publicar.]]
[[TODO: Insertar direccion de correo electronico de contacto para solicitudes RGPD antes de publicar.]]
[[TODO: Insertar domicilio social o pais de establecimiento antes de publicar.]]

Este documento describe como BeaverScan (operado por **[[TODO: nombre/entidad]]**, en adelante "nosotros") recoge, utiliza y protege los datos cuando utilizas beaverscan.app y sus sub-paginas.

---

## 1. El principio fundamental: analisis en el navegador

Cuando sueltas un archivo `.timber` en BeaverScan, **ese archivo se analiza completamente en tu navegador**. El archivo de guardado original nunca se transmite a nuestros servidores. Todo el analisis — balance de produccion, predicciones de sequia, redes de energia, postmortem — se ejecuta localmente mediante JavaScript cargado en tu navegador.

Tu archivo de guardado solo abandona tu dispositivo si decides explicitamente compartir tu analisis (vease la Seccion 3).

---

## 2. Que recopilamos cuando visitas el sitio

### 2.1 Analitica — Plausible (autoalojado, sin cookies)

Utilizamos una instancia autoalojada de [Plausible Analytics](https://plausible.io) que se ejecuta en nuestro propio servidor en Helsinki, Finlandia. Plausible esta configurado para recopilar unicamente datos de visitas agregados y sin cookies. En concreto:

- URL de la pagina visitada
- URL de referencia
- Pais derivado de la direccion IP (solo a nivel de pais; la IP nunca se almacena)
- Navegador y sistema operativo (datos generales, a partir del User-Agent)
- Rango de ancho de pantalla

Plausible **no** instala ninguna cookie. No realiza seguimiento entre sesiones ni entre sitios. No se almacenan datos personales en el servidor de Plausible. No se comparte ningun dato con la propia nube de Plausible.

**Base juridica:** Interes legitimo (Art. 6(1)(f) RGPD). Analitica sin cookies para la mejora del servicio.

### 2.2 Seguimiento de errores — Sentry

Utilizamos [Sentry](https://sentry.io) (alojado en Frankfurt, Alemania) para la monitorizacion de errores. Cuando se produce un error no controlado en el navegador o en el servidor, Sentry captura un seguimiento de pila y metadatos contextuales (version del navegador, mensaje de error, URL de la pagina donde ocurrio).

Sentry esta configurado con un gancho `beforeSend` que elimina cualquier contenido del archivo de guardado de los informes de error. Los seguimientos de pila pueden contener nombres de funciones y numeros de linea de nuestro codigo fuente, pero nunca el contenido de tu archivo `.timber`.

**Base juridica:** Interes legitimo (Art. 6(1)(f) RGPD). La monitorizacion de errores es necesaria para mantener un servicio funcional.

### 2.3 Registros de infraestructura — Cloudflare

Nuestro frontend se sirve a traves de Cloudflare Pages (red edge global). Cloudflare recopila registros de acceso HTTP estandar (direccion IP, User-Agent, URL, codigo de estado HTTP, marca de tiempo) como parte normal del funcionamiento de la CDN. Estos registros son procesados por Cloudflare segun su propia politica de privacidad y el acuerdo de tratamiento de datos que mantenemos con ellos.

**Base juridica:** Interes legitimo (Art. 6(1)(f) RGPD).

### 2.4 Verificacion anti-bot — Cloudflare Turnstile

Cuando envias un share, la solicitud pasa por [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/), el servicio de deteccion de bots sin CAPTCHA de Cloudflare. Turnstile analiza senales del navegador (caracteristicas del entorno JavaScript, patrones de interaccion) del lado del servidor para distinguir a personas de bots automatizados. No instala cookies persistentes ni requiere resolver un puzzle visual.

Turnstile no recibe, procesa ni almacena el contenido de tu archivo de guardado de Timberborn ni el payload derivado del share. Las senales procesadas por Turnstile se limitan a telemetria del navegador utilizada exclusivamente con fines de deteccion de bots.

**Base juridica:** Interes legitimo (Art. 6(1)(f) RGPD). La deteccion de bots es necesaria para proteger el servicio de comparticion de usos automatizados abusivos.

---

## 3. Que recopilamos cuando compartes una colonia

El uso compartido es completamente voluntario. No se sube nada a menos que hagas clic explicitamente en "Compartir" en el panel de control.

Cuando eliges compartir, el siguiente proceso tiene lugar:

### 3.1 Derivacion y depuracion en el navegador (se ejecuta en tu navegador)

Antes de que ningun dato abandone tu navegador, una funcion de derivacion produce un payload reducido a partir de los resultados del analisis en memoria. **El archivo de guardado original nunca se sube.** La derivacion aplica las siguientes reglas:

| Campo | Comportamiento por defecto | Se puede cambiar? |
|---|---|---|
| Nombre del asentamiento | **Omitido** | Si — casilla de verificacion en el dialogo de compartir |
| Marcas de tiempo (capturedAt) | **Omitido** | Si — casilla de verificacion |
| Nombre del mapa | **Siempre omitido** (los nombres de mapa personalizados pueden identificar jugadores) | No — previsto para una version futura |
| Posiciones de edificios | Se incluyen como coordenadas de cuadricula genericas y categoria de 5 segmentos. Sin IDs de entidad ni nombres de plantilla. | No |
| Recuentos de poblacion | Se incluyen | No |
| Dia de la colonia | Se incluye | No |
| Faccion | Se incluye | No |
| Resultados del analisis de produccion | Se incluyen | Parcialmente — mediante el interruptor "incluir postmortem" |
| Resultados del analisis de sequia | Se incluyen | No |
| Analisis de red de energia | Se incluye | No |
| Datos brutos del WorldFile | **Nunca se incluyen** | No |

Los 5 segmentos de edificios son: `house` (vivienda), `production` (produccion), `water` (agua), `power` (energia), `other` (otro). No se incluyen nombres de edificios ni estado interno.

Este codigo de derivacion es de codigo abierto (MIT) y publicamente auditable en https://github.com/dinacode/beaverscan-core.

### 3.2 Que se almacena en nuestros servidores

Cuando envias un share, el backend almacena:

**En Cloudflare R2 (almacenamiento de blobs):**
- El payload derivado y depurado de PII (JSON comprimido con gzip, tipicamente 50-250 KB). Estos son los datos descritos en el apartado 3.1. Se almacena con una clave derivada de tu ID de share.

**En nuestra base de datos PostgreSQL:**
- `id` — un identificador alfanumerico aleatorio de 8 caracteres (tu URL publica de share)
- `game_version` — la version del motor de Timberborn del archivo de guardado
- `colony_day` — el numero del dia de la colonia (entero)
- `is_dead` — si la colonia esta muerta (0 o 1)
- `population_total` — poblacion total (entero)
- `map_w`, `map_h` — dimensiones del mapa en casillas (enteros)
- `client_country` — codigo ISO 3166 de 2 letras del pais derivado de la cabecera `CF-IPCountry` de Cloudflare. No identifica individualmente y se utiliza para analitica agregada.
- `user_agent_hash` — los primeros 16 caracteres hexadecimales de un hash SHA-256 de tu cadena User-Agent. Sin sal. Se usa para deteccion de spam y duplicados. No es reversible al User-Agent original.
- `ip_hash` — un hash SHA-256 de tu direccion IP junto con una sal secreta (nunca la IP en bruto). Se usa para la limitacion de velocidad por IP y la deteccion de abuso. No es reversible a tu direccion IP original.
- `created_at` — marca de tiempo de creacion
- `expires_at` — marca de tiempo de expiracion (30 dias desde la creacion para el nivel gratuito)
- `delete_token_hash` — un hash Argon2/bcrypt del token de eliminacion de un solo uso que se te muestra al crear el share (vease la Seccion 4.2). El token en texto plano se muestra una sola vez y nunca se almacena.
- `view_count` — numero de veces que se ha accedido al share

**Lo que NO se almacena:** nombre del asentamiento (salvo que lo hayas incluido voluntariamente), la direccion IP en bruto, la cadena User-Agent en bruto, tu correo electronico ni ninguna otra informacion de cuenta. No existen cuentas de usuario en la version actual.

**Base juridica:** Necesario para la ejecucion del servicio solicitado (Art. 6(1)(b) RGPD) para el almacenamiento principal, e interes legitimo (Art. 6(1)(f) RGPD) para los campos de prevencion de abuso (ip_hash, user_agent_hash).

### 3.3 Retencion

Los shares del nivel gratuito expiran **30 dias** tras su creacion. Al vencimiento, tanto la fila de la base de datos como el blob de R2 se eliminan. Actualmente no existe un nivel de pago; cuando se introduzca un nivel Supporter ofrecera retencion mas prolongada o indefinida, y esta politica se actualizara en consecuencia.

---

## 4. Tus derechos (RGPD)

Si te encuentras en el Espacio Economico Europeo, el Reino Unido o Suiza, tienes los siguientes derechos sobre tus datos personales:

- **Derecho de acceso** — puedes solicitar una copia de los datos personales que conservamos sobre ti.
- **Derecho de rectificacion** — puedes solicitar la correccion de datos inexactos.
- **Derecho de supresion** — puedes solicitar la eliminacion de tus datos (vease el apartado 4.2 para el mecanismo de eliminacion de shares).
- **Derecho de limitacion** — puedes solicitar que limitemos el tratamiento.
- **Derecho de portabilidad** — puedes solicitar una copia legible por maquina de los datos que has proporcionado.
- **Derecho de oposicion** — puedes oponerte al tratamiento basado en interes legitimo.

Para ejercer estos derechos, contacta con nosotros en: **[[TODO: correo electronico de contacto]]**

### 4.1 Sin cuenta que eliminar (MVP)

No existen cuentas de usuario en la version actual. No se almacena ninguna direccion de correo electronico ni dato de cuenta. Los unicos datos personales asociados a un share son los campos seudonimizados descritos en la Seccion 3.2.

### 4.2 Eliminar un share

Cuando creas un share, el sistema genera un **token de eliminacion de un solo uso** (una cadena aleatoria de 32 caracteres). Este token se muestra una sola vez en el dialogo de compartir inmediatamente despues de crear tu share y no se almacena en texto plano en ningun lugar. Guardalo si deseas poder eliminar tu share posteriormente.

Para eliminar un share, envia una solicitud `DELETE` a:

```
DELETE https://beaverscan.app/api/share/<share_id>
```

con el token de eliminacion en el cuerpo de la solicitud, o contacta con nosotros en **[[TODO: correo electronico de contacto]]** con la URL de tu share y el token de eliminacion.

Tras la eliminacion, la fila de la base de datos queda marcada como eliminada (excluida de todas las consultas publicas) y el blob de R2 se elimina. La fila se purga completamente en el siguiente ciclo de limpieza de retencion.

Si has perdido tu token de eliminacion y deseas eliminar tu share, contacta con nosotros en el correo anterior. Verificaremos la solicitud y eliminaremos el share manualmente.

---

## 5. Encargados de tratamiento de terceros

| Encargado | Finalidad | Datos transferidos | Localizacion |
|---|---|---|---|
| Cloudflare Pages | Alojamiento del frontend | Registros de acceso HTTP (IP, User-Agent, URL) | Red edge global |
| Cloudflare R2 | Almacenamiento de blobs de share derivados | Payload JSON comprimido con gzip (sin PII por defecto) | UE + EE.UU. |
| Cloudflare Turnstile | Verificacion anti-bot en los envios de share | Senales del entorno del navegador (sin contenido del guardado, sin cookies persistentes) | Global (red de Cloudflare) |
| Sentry | Seguimiento de errores | Seguimientos de pila, sin contenido del archivo de guardado | Frankfurt, Alemania (UE) |
| Plausible Analytics (autoalojado) | Analitica de visitas sin cookies | Visitas agregadas, sin cookies, sin seguimiento entre sitios | Helsinki, Finlandia (UE) |
| Stripe | Facturacion (cuando se active el nivel Supporter — todavia no activo) | Correo electronico, pais, metodo de pago, datos de factura | Irlanda + EE.UU. |
| Resend | Correos electronicos transaccionales (todavia no activo) | Correo electronico del destinatario | UE |
| Google AdSense | Publicidad display (cuando se active — todavia no activo) | Cookies de personalizacion — requiere consentimiento de cookies. Vease la Seccion 6. | Global |
| Ko-fi | Propinas puntuales (cuando se active) | Correo electronico del donante (opcional) | Reino Unido |

"Todavia no activo" significa que la integracion existe en nuestros planes pero no esta en funcionamiento actualmente. Esta politica se actualizara antes de que se active cada integracion.

---

## 6. Cookies y seguimiento

**Estado actual (a 3 de junio de 2026): BeaverScan no utiliza ninguna cookie.**

Plausible Analytics (nuestro proveedor de analitica) ha sido elegido precisamente porque opera sin cookies y no realiza huellas digitales de los navegadores.

Actualmente no hay ninguna red publicitaria activa. Si y cuando se active Google AdSense, instalara cookies publicitarias que requeriran consentimiento en virtud de la legislacion de la UE/Reino Unido/Suiza. Antes de activar AdSense, implementaremos un mecanismo de consentimiento de cookies que:

- Se mostrara unicamente a los visitantes de la UE/EEE, Reino Unido y Suiza (detectados en el servidor a traves de la cabecera `CF-IPCountry` de Cloudflare).
- Bloqueara los scripts de AdSense hasta que se otorgue el consentimiento.
- Permitira retirar el consentimiento en cualquier momento.

Esta politica se actualizara cuando se realice este cambio.

---

## 7. Transferencias de datos fuera del EEE

Algunos encargados de tratamiento listados en la Seccion 5 estan ubicados fuera del Espacio Economico Europeo (principalmente en Estados Unidos). En tal caso, las transferencias se realizan bajo las clausulas contractuales tipo (CCT) aprobadas por la Comision Europea, o mediante un mecanismo de adecuacion equivalente. Cloudflare, Sentry y Stripe mantienen Acuerdos de Tratamiento de Datos que incluyen CCT.

---

## 8. Seguridad

- El contenido del archivo de guardado se analiza en el cliente y nunca se transmite a nuestros servidores.
- Los payloads de share derivados se almacenan en Cloudflare R2 con controles de acceso.
- Las direcciones IP nunca se almacenan en bruto; solo se conserva un hash SHA-256 con sal.
- Los tokens de eliminacion se almacenan como hashes Argon2/bcrypt; el token en texto plano se muestra una sola vez y se descarta.
- Las URLs de descarga de R2 son URLs firmadas con tiempo limitado (expiracion de 15 minutos).
- Todas las conexiones utilizan HTTPS con HSTS habilitado.

---

## 9. Contacto y autoridad de control

Para consultas sobre esta politica de privacidad o para ejercer tus derechos RGPD, contacta con:

**[[TODO: nombre/entidad]]**
**[[TODO: correo electronico de contacto]]**
**[[TODO: domicilio]]**

Si no estas satisfecho con nuestra respuesta, tienes derecho a presentar una reclamacion ante tu autoridad de control local. En Espana, la autoridad competente es la **Agencia Espanola de Proteccion de Datos (AEPD)** en [aepd.es](https://www.aepd.es).

---

## 10. Cambios en esta politica

Si se realizan cambios sustanciales en esta politica, actualizaremos la fecha de "Ultima actualizacion" en la parte superior y, cuando sea apropiado, proporcionaremos un aviso mas destacado. El uso continuado de BeaverScan despues de los cambios implica la aceptacion de la politica actualizada.
