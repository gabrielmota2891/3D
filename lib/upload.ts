import type { MediaKind } from "./types.ts";

const MB = 1024 * 1024;

/** Vercel corta las peticiones grandes antes de que lleguen a la app; el margen cubre el resto del formulario. */
export function uploadLimit(env: Record<string, string | undefined>): number {
  if (!env.VERCEL) return 100 * MB;
  return (env.VERCEL_SUPPORT_LARGE_REQUEST_BODY === "1" ? 19 : 4.2) * MB;
}

const LIMIT = Number(process.env.NEXT_PUBLIC_UPLOAD_LIMIT) || 100 * MB;

/** Deja el archivo listo para subir: una imagen que no cabe se recomprime y, solo si hace falta, se reduce. */
export async function fit(file: File, kind: MediaKind, limit = LIMIT): Promise<File> {
  if (file.size <= limit) return file;
  const max = `${Math.floor(limit / MB)} MB`;
  if (kind !== "image") throw new Error(`Ese archivo pasa de ${max}. Usa uno más corto o ligero, o pega un enlace.`);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Esa imagen pasa de ${max} y el navegador no puede reducirla. Prueba en JPG o PNG.`);
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    for (let side = Math.min(4096, Math.max(bitmap.width, bitmap.height)); side >= 512; side *= 0.75) {
      const k = side / Math.max(bitmap.width, bitmap.height);
      canvas.width = Math.round(bitmap.width * k);
      canvas.height = Math.round(bitmap.height * k);
      ctx.fillStyle = "#fff"; // JPG no guarda transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.92, 0.82]) {
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
        if (blob && blob.size <= limit) return new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" });
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error(`No he podido reducir la imagen por debajo de ${max}.`);
}
