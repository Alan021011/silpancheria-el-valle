import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { decodeJpeg, photoPath } from "@/lib/api/photo-files";
import { body, fail, ok } from "@/lib/api/respond";
import { requireActor, staffUpdate } from "@/lib/api/staff";
import { requireRole } from "@/lib/auth/actor";
import { setPhoto } from "@/lib/state/settings";

/** Admin uploads the restaurant's own photo of a dish, or removes it (image: null). */
export async function POST(req: Request) {
  try {
    requireRole(await requireActor(req), "admin");
    const { key, image } = await body<{ key: string; image: string | null }>(req);
    const file = photoPath(String(key));
    if (image === null) {
      await unlink(file).catch(() => undefined);
    } else {
      const data = decodeJpeg(image);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, data);
    }
    await staffUpdate(req, (s) => ({ state: setPhoto(s, key, image === null ? null : Date.now()), action: image === null ? "quitar_foto" : "subir_foto", target: key }));
    return ok({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
