import { requireAuth } from "@/lib/auth/utils";
import { AdminSidebar } from "@/components/admin/sidebar";
import { AdminShell } from "@/components/admin/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuth();

  return (
    <div className="min-h-screen bg-background">
      <div className="flex h-screen">
        <AdminShell>
          <AdminSidebar />
          <div className="flex-1 flex flex-col">
            {children}
          </div>
        </AdminShell>
      </div>
    </div>
  );
}
