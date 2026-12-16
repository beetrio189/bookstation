import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AccountMenu } from "@/components/account-menu";
import {
  ADMIN_NAV,
  AdminMobileNav,
  AdminSidebar,
  canOpenAdminItem,
} from "@/components/admin/admin-sidebar";
import { getRole, guardArea } from "@/lib/session";

// Khu quản trị cho admin, kiểm duyệt viên và nhân viên kinh doanh (Figma "Khung quản trị").
// Mở thẳng URL của mục không thuộc role mình thì về trang đầu khu quản trị.
export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ location }) => {
    await guardArea("admin");

    const item = ADMIN_NAV.find(
      ({ to }) =>
        location.pathname === to || location.pathname.startsWith(`${to}/`),
    );

    if (item && !canOpenAdminItem(item, getRole())) {
      throw redirect({ to: "/admin" });
    }
  },
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <div className="flex min-h-screen bg-cream">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col px-4 pt-4 pb-10 md:px-10 lg:pt-7.5 2xl:px-20">
        {/* Màn hẹp: nút ☰ bên trái, menu tài khoản bên phải */}
        <header className="flex items-center justify-between lg:justify-end">
          <AdminMobileNav />
          <AccountMenu />
        </header>
        <main className="flex flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
