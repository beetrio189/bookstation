import { redirect } from "@tanstack/react-router";
import { api, refreshSession } from "@/lib/api";
import { getAccessToken, setAccessToken } from "@/lib/auth-token";

// Khớp RoleCode của backend
export type Role =
  "reader" | "publisher" | "editor" | "admin" | "moderator" | "sales";

export type Area = "admin" | "publisher" | "reader";

// Khu của mỗi role (khu độc giả thì role nào cũng vào xem được, xem guardArea)
const AREA_OF: Record<Role, Area> = {
  admin: "admin",
  moderator: "admin",
  sales: "admin",
  publisher: "publisher",
  editor: "publisher",
  reader: "reader",
};

const AREA_HOME = {
  admin: "/admin",
  publisher: "/publisher",
  reader: "/",
} as const satisfies Record<Area, string>;

export const areaOf = (role: Role): Area => AREA_OF[role];

export const homeOf = (role: Role | null) =>
  role ? AREA_HOME[AREA_OF[role]] : AREA_HOME.reader;

// Payload access token. Chỉ giải mã để biết hiện giao diện nào, không xác thực
// chữ ký: quyền thật do backend kiểm tra. Token hết hạn vẫn đọc được; gọi API sẽ tự refresh.
function readTokenPayload(): Record<string, unknown> | null {
  const token = getAccessToken();

  if (!token) {
    return null;
  }

  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");

    return JSON.parse(atob(payload)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getRole(): Role | null {
  const role = readTokenPayload()?.role;

  return typeof role === "string" && role in AREA_OF ? (role as Role) : null;
}

// users.id của người đang đăng nhập (claim sub)
export function getUserId(): string | null {
  const sub = readTokenPayload()?.sub;

  return typeof sub === "string" ? sub : null;
}

/**
 * Tài khoản có đăng nhập bằng email + mật khẩu (provider "local") không. Tài khoản
 * chỉ đăng nhập Google thì không có mật khẩu để đổi, ẩn mục "Đổi mật khẩu".
 */
export function hasLocalLogin(): boolean {
  const providers = readTokenPayload()?.providers;

  return Array.isArray(providers) && providers.includes("local");
}

// Chưa có token (xóa dữ liệu trình duyệt...) thì thử refresh bằng cookie một lần
// mỗi lần mở app, khỏi gọi lại mỗi lần chuyển trang khi là khách
let hasTriedRefresh = false;

async function resolveRole(): Promise<Role | null> {
  if (!getAccessToken() && !hasTriedRefresh) {
    hasTriedRefresh = true;
    await refreshSession();
  }

  return getRole();
}

/**
 * Dùng trong `beforeLoad` của layout mỗi khu, chạy trước khi vẽ. Khu độc giả là trang
 * công khai: khách và mọi role đều vào được (quản trị/NXB chỉ xem, các trang tự ẩn nút
 * viết); trang riêng của độc giả dùng guardReaderOnly. Khu admin/publisher: chưa đăng
 * nhập về /login, sai khu về trang chủ khu của mình.
 */
export async function guardArea(area: Area) {
  const role = await resolveRole();

  if (area === "reader") {
    return;
  }

  if (!role) {
    throw redirect({ to: "/login" });
  }

  if (areaOf(role) !== area) {
    throw redirect({ to: homeOf(role) });
  }
}

// Trang riêng của độc giả (Thông tin của tôi…): khách về /login, role khác về khu của mình
export function guardReaderOnly() {
  const role = getRole();

  if (role === null) {
    throw redirect({ to: "/login" });
  }

  if (role !== "reader") {
    throw redirect({ to: homeOf(role) });
  }
}

// Thu hồi refresh token (cookie) rồi xóa access token
export async function logout() {
  try {
    await api("/auth/logout", { method: "POST" });
  } finally {
    setAccessToken(null);
  }
}
