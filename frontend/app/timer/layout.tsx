import DashboardShell from "@/components/DashboardShell";
import RequireAuth from "@/components/RequireAuth";

export default function TimerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth>
      <DashboardShell>{children}</DashboardShell>
    </RequireAuth>
  );
}
