import { Suspense } from "react";
import { AppProvider } from "@/components/app-context";
import { Shell } from "@/components/shell";

/** Staff screens share the live state and navigation. Client pages do not. */
export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <Suspense>
        <Shell>{children}</Shell>
      </Suspense>
    </AppProvider>
  );
}
