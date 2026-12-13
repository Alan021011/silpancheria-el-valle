import { readFile } from "node:fs/promises";
import { connection } from "next/server";
import { photoPath } from "@/lib/api/photo-files";
import { fail } from "@/lib/api/respond";

/** Public: the diner's menu shows these photos. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  await connection();
  try {
    const file = photoPath((await params).key);
    const data = await readFile(file).catch(() => null);
    if (!data) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(data), {
      // The URL carries the upload time, so a new photo has a new address.
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    return fail(e);
  }
}
