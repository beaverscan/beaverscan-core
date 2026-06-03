# Sobre BeaverScan

Ultima actualizacion: 2026-06-03

## Que es BeaverScan?

BeaverScan es una herramienta de analisis gratuita y basada en el navegador para [Timberborn](https://timberborn.net), el juego de supervivencia y construccion de ciudades de Mechanistry.

Responde a las preguntas que tu colonia te plantea: Por que se acaba la comida? Sobreviviremos a la proxima sequia? Que colapso la red electrica? BeaverScan lee tu archivo de guardado y te ofrece un panel visual con las respuestas.

Cosas clave que hace BeaverScan:

- **Balance de produccion** — muestra que bienes estan en superavit, cuales en deficit y que edificios estan inactivos.
- **Proyeccion de supervivencia ante la sequia** — calcula cuantos dias de reservas de agua y comida tienes bajo diferentes escenarios de sequia.
- **Analisis de la red electrica** — mapea tus redes de energia mecanica e identifica generadores en riesgo de apagarse durante una sequia.
- **Postmortem** — si tu colonia ha muerto, reconstruye una linea de tiempo y propone la causa mas probable.
- **Comparte tu colonia** — genera un enlace publico con una imagen de vista previa que puedes publicar en Reddit, Discord o compartir con amigos.

## Privacidad ante todo

BeaverScan analiza tu archivo `.timber` completamente en tu navegador. El archivo de guardado original nunca se envia a nuestros servidores. Todo el calculo ocurre en local.

Si decides compartir una colonia, subimos una version derivada y reducida de privacidad de los resultados del analisis, no el archivo de guardado original. Los nombres de asentamiento y las marcas de tiempo se omiten por defecto. Puedes revisar exactamente que se incluye en el dialogo de compartir antes de confirmar.

La logica de derivacion es de codigo abierto y auditable (vease mas abajo).

## Codigo abierto

El motor de analisis, el parser y el frontend son de codigo abierto bajo la licencia MIT:

**https://github.com/dinacode/beaverscan-core**

La licencia MIT es la misma que usa el kit oficial de modding de Mechanistry, lo que esta en linea con la cultura de colaboracion abierta de la comunidad de mods de Timberborn.

Las contribuciones son bienvenidas. Si encuentras un error, notas que falta un edificio en el catalogo o quieres anadir compatibilidad con una nueva version del juego, abre una issue o un pull request.

## No es oficial

BeaverScan es un proyecto independiente de fans. No esta afiliado, respaldado ni patrocinado por Mechanistry.

Timberborn es una marca registrada de Mechanistry sp. z o.o.

## Quien lo hizo?

[[TODO: Decide como quieres identificarte aqui. Opciones: (a) tu nombre real, (b) un pseudonimo o nombre que uses publicamente en la comunidad de Timberborn, (c) algo generico como "un desarrollador independiente y fan de Timberborn". Esta es tu decision — inserta lo que prefieras. El aviso legal (/legal) requiere la identidad real del operador por cumplimiento normativo, pero esta pagina Sobre puede usar la atribucion que mejor te parezca.]]

## Contacto

Para informes de errores y solicitudes de funcionalidades: abre una issue en GitHub en https://github.com/dinacode/beaverscan-core

Para solicitudes legales, de privacidad o de retirada de contenido: **[[TODO: correo electronico de contacto]]**
