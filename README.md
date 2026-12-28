# AnVai

Estudio de imagen, vídeo, audio y 3D sobre [MuAPI](https://muapi.ai). Cada idea es un hilo: creas una pieza y sigues cosiendo desde ella (animarla, mejorarla, editarla) sin perder los pasos anteriores.

- **Todos los modelos.** El catálogo se lee en vivo de MuAPI, y los controles de cada modelo salen de su propio esquema. Si MuAPI añade un modelo, aparece solo.
- **La frase es el formulario.** «Crear imagen con Nano Banana Pro, en formato 9:16, a 2k»: cada parte subrayada se toca y se cambia.
- **Asistente de prompts.** Conoce el modelo y los ajustes que tienes puestos. Sus propuestas se aplican con un botón.
- **Precio antes de crear**, modo claro y modo oscuro, y uso en móvil.

## Ponerla en marcha

Necesitas Node 22.18 o posterior.

```bash
npm install
npm run dev
```

Abre http://localhost:3000, pulsa **Conectar MuAPI** y pega tu clave de [muapi.ai/access-keys](https://muapi.ai/access-keys). La cuenta necesita saldo para crear, subir archivos y usar el asistente.

La clave se guarda en una cookie `httpOnly` del navegador. No hay clave en el servidor ni en el código, así que cada persona que use la app gasta su propio saldo.

### Probar sin clave ni saldo

El **modo de prueba** (en la pantalla inicial o en Ajustes) muestra el resultado de ejemplo que MuAPI publica de cada modelo. Sirve para conocer la app: no usa tu prompt, y el asistente y las subidas siguen necesitando saldo.

## Publicarla en Vercel

1. Con el código ya en la rama `main`, entra en [vercel.com/new](https://vercel.com/new) con tu cuenta de GitHub y elige este repositorio.
2. Pulsa **Deploy**. Vercel detecta Next.js solo: no hay nada que configurar ni claves que añadir.
3. Abre la dirección en el móvil, pulsa **Conectar** y pega tu clave. Con «Añadir a pantalla de inicio» se abre como una app.

Cualquiera que tenga la dirección puede abrirla, pero cada persona necesita su propia clave de MuAPI: nadie gasta tu saldo. La página pide a los buscadores que no la muestren.

Opcional: la variable `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` activa la [beta de Vercel](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib) que sube el límite de archivos a unos 20 MB. Añádela en los ajustes del proyecto y vuelve a desplegar.

## Límites

- Los hilos y el chat se guardan en el navegador (`localStorage`), no en una base de datos: no se comparten entre dispositivos.
- Los archivos creados viven en los servidores de MuAPI. Descarga lo que quieras conservar.
- En Vercel, las imágenes de más de 4 MB se reducen antes de subir. Para vídeos y audios mayores, pega un enlace.

## Código

| Ruta | Qué hace |
| --- | --- |
| `lib/muapi.ts` | Cliente de MuAPI en el servidor: catálogo, caché y errores |
| `lib/schema.ts` | Convierte el esquema de un modelo en campos, valida y prepara el envío |
| `lib/assistant.ts` | Instrucciones del asistente y lectura de sus propuestas |
| `lib/tools.ts` | Herramientas y qué modelos entran en cada una |
| `components/Mesa.tsx` | La frase, el prompt y el botón de crear |
| `components/Strands.tsx` | Los hilos |

`npm test` ejecuta las pruebas; `npm run typecheck`, los tipos.
