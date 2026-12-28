import type { MediaKind, Model } from "./types.ts";

export type Tool = {
  id: string;
  label: string;
  hint: string;
  defaultModel: string;
  accepts?: MediaKind;
  match: (m: Model) => boolean;
};

const inCat = (...cats: string[]) => (m: Model) => cats.includes(m.category);
const FACE = /face-swap|face-expression|headswap|pulid|ideogram-character/;
const UPSCALE = /upscal|enhancer|seedvr/;
const LIPSYNC = /lip-?sync|latent-?sync|avatar|infinitetalk|omnihuman/;

export const TOOLS: Tool[] = [
  { id: "image", label: "Crear imagen", hint: "De texto a imagen", defaultModel: "nano-banana-pro", match: inCat("Text to Image") },
  { id: "edit", label: "Editar imagen", hint: "Retoca o combina fotos", defaultModel: "nano-banana-pro-edit", accepts: "image", match: inCat("Image to Image") },
  { id: "animate", label: "Animar imagen", hint: "De imagen a vídeo", defaultModel: "kling-v3.0-pro-image-to-video", accepts: "image", match: inCat("Image to Video") },
  { id: "video", label: "Crear vídeo", hint: "De texto a vídeo", defaultModel: "kling-v3.0-pro-text-to-video", match: inCat("Text to Video") },
  { id: "video-edit", label: "Editar vídeo", hint: "Cambia o alarga un vídeo", defaultModel: "wan2.7-video-edit", accepts: "video", match: inCat("Video to Video") },
  { id: "face", label: "Cambiar cara", hint: "Usa solo caras tuyas o con permiso", defaultModel: "ai-image-face-swap", accepts: "image", match: (m) => FACE.test(m.name) },
  { id: "avatar", label: "Hacer hablar", hint: "Sincroniza labios con un audio", defaultModel: "infinitetalk-image-to-video", accepts: "image", match: (m) => m.category === "Audio to Video" || LIPSYNC.test(m.name) },
  { id: "upscale", label: "Mejorar calidad", hint: "Más resolución y detalle", defaultModel: "topaz-image-upscale", accepts: "image", match: (m) => UPSCALE.test(m.name) },
  { id: "audio", label: "Voz y música", hint: "Canciones, voces y efectos", defaultModel: "suno-create-music", match: inCat("Text to Audio", "Audio to Audio", "Video to Audio") },
  { id: "3d", label: "Objetos 3D", hint: "Modelos en formato GLB", defaultModel: "tripo3d-h31-image-to-3d", accepts: "image", match: inCat("Image to 3D", "Text to 3D") },
  { id: "lora", label: "Estilos LoRA", hint: "Entrena y usa tu propio estilo", defaultModel: "z-image-turbo-text-to-image-lora", match: inCat("Lora Support", "Training") },
];

/** Red de seguridad: aquí cae cualquier categoría que las demás herramientas no recojan, también las que MuAPI añada. */
TOOLS.push({
  id: "text",
  label: "Texto y utilidades",
  hint: "Modelos de texto, transcripción y más",
  defaultModel: "claude-sonnet-5-6",
  match: (m) => !TOOLS.some((t) => t.id !== "text" && t.match(m)),
});

export const toolById = (id: string) => TOOLS.find((t) => t.id === id) ?? TOOLS[0];
export const toolForModel = (m: Model, prefer?: string) =>
  TOOLS.find((t) => t.id === prefer && t.match(m)) ?? TOOLS.find((t) => t.match(m)) ?? TOOLS[TOOLS.length - 1];

const UNFILTERED = /spicy|ablit|oblit|derestrict|uncensor|nsfw|unfiltered|erotic|adult content/i;
export const isUnfiltered = (name: string, description: string) => UNFILTERED.test(`${name} ${description}`);
