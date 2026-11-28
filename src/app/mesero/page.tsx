import { AppProvider } from "@/components/app-context";
import { WaiterApp } from "@/components/waiter/waiter-app";

/** The waiter has a phone-first app of their own, designed with Google Stitch. */
export default function Page() {
  return (
    <AppProvider>
      <div className="min-h-screen bg-wt-bg text-wt-ink">
        <WaiterApp />
      </div>
    </AppProvider>
  );
}
