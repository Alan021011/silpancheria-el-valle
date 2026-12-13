// Public page behind each table's QR or NFC card: /m/<table number>.
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClientTable } from "@/components/client/client-table";
import { MAX_TABLES } from "@/lib/domain/staff";

async function Table({ params }: { params: Promise<{ mesa: string }> }) {
  const table = Number((await params).mesa);
  if (!Number.isInteger(table) || table < 1 || table > MAX_TABLES) notFound();
  return <ClientTable table={table} />;
}

export default function Page({ params }: { params: Promise<{ mesa: string }> }) {
  return (
    <Suspense>
      <Table params={params} />
    </Suspense>
  );
}
