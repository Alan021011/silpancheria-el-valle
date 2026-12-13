// Dish photos are files beside the saved data, not inside it.
import path from "node:path";
import { PHOTO_KEYS } from "../domain/photos";
import { DomainError } from "../state/model";
import { dataFile } from "../state/store";

export const MAX_PHOTO_BYTES = 700_000;

/** Only known keys become file names, so a request can never reach another path. */
export function photoPath(key: string): string {
  if (!PHOTO_KEYS.includes(key)) throw new DomainError("Foto desconocida");
  return path.join(path.dirname(dataFile()), "photos", `${key}.jpg`);
}

/** The screens send a JPEG as a data URL, already reduced in size. */
export function decodeJpeg(image: unknown): Buffer {
  const match = typeof image === "string" ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(image) : null;
  const data = Buffer.from(match?.[1] ?? "", "base64");
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new DomainError("La foto no es una imagen válida");
  if (data.length > MAX_PHOTO_BYTES) throw new DomainError("La foto es demasiado grande");
  return data;
}
