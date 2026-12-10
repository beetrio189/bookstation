import {
  BookOpen,
  Building2,
  ChartLine,
  ClipboardList,
  Flag,
  Package,
  Users,
} from "lucide-react";
import {
  AreaMobileNav,
  AreaSidebar,
  type AreaNavItem,
} from "@/components/area-sidebar";
import { getRole } from "@/lib/session";

const NAV: (AreaNavItem & {
  // Chỉ chủ NXB thấy (lịch sử gói có giá thực thu)
  ownerOnly?: boolean;
  // Chỉ biên tập viên thấy (chủ NXB không quản lý sách)
  editorOnly?: boolean;
})[] = [
  // Chủ NXB chỉ xem danh sách để vào thống kê từng sách
  { to: "/publisher/books", label: "Sách", icon: BookOpen },
  { to: "/publisher/editors", label: "Biên tập viên", icon: Users },
  { to: "/publisher/surveys", label: "Khảo sát", icon: ClipboardList },
  // Chỉ biên tập viên xử lý khiếu nại sách
  {
    to: "/publisher/reports",
    label: "Khiếu nại",
    icon: Flag,
    editorOnly: true,
  },
  {
    to: "/publisher/subscription",
    label: "Gói hội viên",
    icon: Package,
    ownerOnly: true,
  },
  {
    to: "/publisher/stats",
    label: "Thống kê",
    icon: ChartLine,
    ownerOnly: true,
  },
  // Chỉ biên tập viên sửa trang NXB; chủ NXB xem ở trang công khai
  {
    to: "/publisher/profile",
    label: "Trang nhà xuất bản",
    icon: Building2,
    editorOnly: true,
  },
];

function navProps() {
  const isOwner = getRole() === "publisher";

  return {
    home: "/publisher" as const,
    label: "NHÀ XUẤT BẢN",
    items: NAV.filter((item) => (isOwner ? !item.editorOnly : !item.ownerOnly)),
  };
}

export function PublisherSidebar() {
  return <AreaSidebar {...navProps()} />;
}

export function PublisherMobileNav() {
  return <AreaMobileNav {...navProps()} />;
}
