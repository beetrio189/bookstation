import {
  Ban,
  Building2,
  ChartLine,
  Flag,
  Package,
  Settings,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import {
  AreaMobileNav,
  AreaSidebar,
  type AreaNavItem,
} from "@/components/area-sidebar";
import { getRole, type Role } from "@/lib/session";

type AdminRole = Extract<Role, "admin" | "moderator" | "sales">;

// Mỗi mục ghi các role được vào. Dùng cho cả sidebar lẫn chặn URL (routes/admin/route.tsx)
export const ADMIN_NAV: (AreaNavItem & { roles: AdminRole[] })[] = [
  {
    to: "/admin/publishers",
    label: "Nhà xuất bản",
    icon: Building2,
    roles: ["admin", "moderator", "sales"],
  },
  {
    to: "/admin/staff",
    label: "Đội ngũ quản trị",
    icon: ShieldCheck,
    roles: ["admin", "moderator", "sales"],
  },
  {
    to: "/admin/readers",
    label: "Độc giả",
    icon: Users,
    roles: ["admin", "moderator"],
  },
  {
    to: "/admin/reports",
    label: "Khiếu nại",
    icon: Flag,
    roles: ["admin", "moderator"],
  },
  {
    to: "/admin/plans",
    label: "Gói hội viên",
    icon: Package,
    roles: ["sales"],
  },
  { to: "/admin/genres", label: "Thể loại", icon: Tags, roles: ["moderator"] },
  {
    to: "/admin/banned-words",
    label: "Từ ngữ cấm",
    icon: Ban,
    roles: ["moderator"],
  },
  { to: "/admin/stats", label: "Thống kê", icon: ChartLine, roles: ["admin"] },
  {
    to: "/admin/settings",
    label: "Cài đặt",
    icon: Settings,
    roles: ["admin", "moderator", "sales"],
  },
];

export const canOpenAdminItem = (
  item: (typeof ADMIN_NAV)[number],
  role: Role | null,
) => (item.roles as (Role | null)[]).includes(role);

function navProps() {
  const role = getRole();

  return {
    home: "/admin" as const,
    label: "QUẢN TRỊ",
    items: ADMIN_NAV.filter((item) => canOpenAdminItem(item, role)),
  };
}

export function AdminSidebar() {
  return <AreaSidebar {...navProps()} />;
}

export function AdminMobileNav() {
  return <AreaMobileNav {...navProps()} />;
}
