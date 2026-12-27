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

## Límites

- Los hilos y el chat se guardan en el navegador (`localStorage`), no en una base de datos: no se comparten entre dispositivos.
- Los archivos creados viven en los servidores de MuAPI. Descarga lo que quieras conservar.
- En Vercel, las subidas que pasan por la app están limitadas a unos 4,5 MB. Para archivos mayores, pega un enlace o usa un servidor propio.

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
