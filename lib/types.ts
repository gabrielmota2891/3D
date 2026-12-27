export type Model = {
  name: string;
  description: string;
  category: string;
  family: string;
  cost: number;
  dynamic: boolean;
  soon: boolean;
  /** Modelos sin moderación o para adultos: ocultos salvo que se activen en Ajustes. */
  unfiltered: boolean;
};

export type MediaKind = "image" | "video" | "audio" | "file";

export type FieldKind =
  | "text" | "long" | "number" | "bool" | "select"
  | "media" | "mediaList" | "lines" | "objects";

export type Value = string | number | boolean | Value[] | { [k: string]: Value } | undefined;
export type Values = Record<string, Value>;

export type Field = {
  name: string;
  label: string;
  help: string;
  kind: FieldKind;
  required: boolean;
  media?: MediaKind;
  default?: Value;
  example?: string;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  options?: (string | number)[];
  maxItems?: number;
  minItems?: number;
  maxLength?: number;
  fields?: Field[];
};

export type ModelDetail = {
  name: string;
  fields: Field[];
  sample?: { url: string; kind: OutputKind };
};

export type OutputKind = MediaKind | "text";
export type Output = { kind: OutputKind; value: string };

export type JobStatus = "running" | "done" | "failed";
export type Job = {
  id: string;
  requestId?: string;
  /** Hilo al que pertenece y pieza de la que sale. */
  strand: string;
  parent?: string;
  dye: number;
  model: string;
  tool: string;
  values: Values;
  status: JobStatus;
  outputs: Output[];
  error?: string;
  createdAt: number;
  finishedAt?: number;
  cost?: number;
  favorite?: boolean;
  /** Resultado de ejemplo publicado por MuAPI, no creado con el prompt del usuario. */
  sample?: boolean;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type Draft = {
  tool: string;
  model: string;
  values: Values;
  count: number;
  strand: string;
  dye: number;
  parent?: string;
};

export type Prefs = { llm: string; unfiltered: boolean; practice: boolean; theme: "system" | "light" | "dark" };
