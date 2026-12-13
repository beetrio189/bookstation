import {
  Ban,
  Building2,
  ChartLine,
  Flag,
  Package,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import {
  AreaMobileNav,
  AreaSidebar,
  type AreaNavItem,
} from "@/components/area-sidebar";
import { getRole } from "@/lib/session";

const NAV: (AreaNavItem & {
  // Chỉ KDV thấy (admin chỉ quản lý tài khoản)
  moderatorOnly?: boolean;
  // Chỉ admin thấy
  adminOnly?: boolean;
})[] = [
  { to: "/admin/publishers", label: "Nhà xuất bản", icon: Building2 },
  { to: "/admin/moderators", label: "Kiểm duyệt viên", icon: ShieldCheck },
  { to: "/admin/readers", label: "Độc giả", icon: Users },
  { to: "/admin/reports", label: "Khiếu nại", icon: Flag },
  {
    to: "/admin/plans",
    label: "Gói hội viên",
    icon: Package,
    moderatorOnly: true,
  },
  { to: "/admin/genres", label: "Thể loại", icon: Tags, moderatorOnly: true },
  {
    to: "/admin/banned-words",
    label: "Từ ngữ cấm",
    icon: Ban,
    moderatorOnly: true,
  },
  { to: "/admin/stats", label: "Thống kê", icon: ChartLine, adminOnly: true },
];

function navProps() {
  const isModerator = getRole() === "moderator";

  return {
    home: "/admin" as const,
    label: "QUẢN TRỊ",
    items: NAV.filter((item) =>
      isModerator ? !item.adminOnly : !item.moderatorOnly,
    ),
  };
}

export function AdminSidebar() {
  return <AreaSidebar {...navProps()} />;
}

export function AdminMobileNav() {
  return <AreaMobileNav {...navProps()} />;
}
