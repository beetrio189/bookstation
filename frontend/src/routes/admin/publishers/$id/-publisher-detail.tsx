import {
  ArrowLeft,
  Ban,
  CircleCheck,
  KeyRound,
  LockKeyhole,
  LockKeyholeOpen,
  Trash2,
} from "lucide-react";
import { imageUrl } from "@/lib/cloudinary";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  PasswordBadge,
  PublisherStatusBadges,
} from "@/components/admin/account-badges";
import { InfoRow } from "@/components/admin/info-row";
import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { Avatar } from "@/components/avatar";
import { actionButton } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/staff";
import { type PublisherDetail as Detail } from "@/lib/publishers";
import { getRole } from "@/lib/session";
import { SubscriptionHistory } from "./-subscription-history";

const route = getRouteApi("/admin/publishers/$id/");
const NOT_FOUND_STATUS = 404;

type Action = "reset" | "lock" | "unlock" | "delete" | "suspend" | "unsuspend";

export const BACK_LINK_CLASS =
  "mt-5 flex w-fit items-center gap-2 text-lg font-bold hover:underline";

// "Nhà xuất bản và 4 biên tập viên" / "Nhà xuất bản" khi chưa có biên tập viên
const accountsPhrase = (editorCount: number) =>
  editorCount > 0
    ? `Nhà xuất bản và ${editorCount} biên tập viên`
    : "Nhà xuất bản";

/**
 * Theo Figma "NXB / Chi tiết (đang hoạt động | bị khóa | bị đình chỉ, KDV xem | admin xem)"
 * và các hộp thoại xác nhận. Admin quản lý tài khoản (đặt lại mật khẩu, khóa, xóa, biên tập
 * viên); KDV đình chỉ; nhân viên kinh doanh cấp gói.
 */
export function PublisherDetail() {
  const { id } = route.useParams();
  const navigate = route.useNavigate();
  const isAdmin = getRole() === "admin";
  // Đình chỉ chỉ KDV; lịch sử gói chỉ nhân viên kinh doanh
  const isModerator = getRole() === "moderator";
  const isSales = getRole() === "sales";
  const [detail, setDetail] = useState<Detail | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [action, setAction] = useState<Action | null>(null);

  const load = useCallback(() => {
    api<Detail>(`/admin/publishers/${id}`, { auth: true })
      .then((data) => {
        setDetail(data);
        setIsNotFound(false);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === NOT_FOUND_STATUS) {
          setIsNotFound(true);
        }
      });
  }, [id]);

  useEffect(load, [load]);

  const toList = () => void navigate({ to: "/admin/publishers" });

  // Đã bị xóa (bởi người khác) trong lúc đang xem
  const handleGone = () => {
    toast.error("Nhà xuất bản này không còn tồn tại");
    toList();
  };

  const back = (
    <Link to="/admin/publishers" className={BACK_LINK_CLASS}>
      <ArrowLeft className="size-5.5" />
      Quay lại
    </Link>
  );

  if (isNotFound) {
    return (
      <>
        {back}
        <p className="mt-6 rounded-[20px] bg-white px-5 py-6 text-xl font-semibold sm:px-12 sm:py-11">
          Không tìm thấy nhà xuất bản này.
        </p>
      </>
    );
  }

  if (!detail) {
    return back;
  }

  const isLocked = detail.status === "locked";
  const isSuspended = detail.publisherStatus === "suspended";
  const accounts = accountsPhrase(detail.editorCount);
  const dialogProps = (kind: Action) => ({
    open: action === kind,
    onOpenChange: (open: boolean) => setAction(open ? kind : null),
    onGone: handleGone,
  });
  const post = (path: string) => (note: string) =>
    api(`/admin/publishers/${id}/${path}`, {
      method: "POST",
      auth: true,
      silent: true,
      body: { note },
    });

  return (
    <>
      {back}

      <section className="mt-6 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:gap-8 sm:px-12 sm:py-11">
        {isLocked && (
          <p className="rounded-xl bg-[#ff6d6d]/10 px-4.5 py-3.5 text-base/[1.4] font-semibold text-[#ff6d6d]">
            Tài khoản nhà xuất bản
            {detail.editorCount > 0 &&
              ` và ${detail.editorCount} biên tập viên`}{" "}
            đang bị khóa, không đăng nhập được.
            {!isSuspended && " Sách và khảo sát vẫn hiển thị với độc giả."}
          </p>
        )}
        {isSuspended && (
          <p className="rounded-xl bg-[#ff6d6d]/10 px-4.5 py-3.5 text-base/[1.4] font-semibold text-[#ff6d6d]">
            Nhà xuất bản đang bị đình chỉ: độc giả không xem được sách và khảo
            sát.
            {!isLocked &&
              " Đình chỉ không khóa tài khoản, biên tập viên vẫn quản lý được sách và khảo sát."}
          </p>
        )}

        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-8">
          <Avatar src={imageUrl(detail.logoPublicId, "logoLarge")} size={120} />
          <div className="flex min-w-0 flex-col gap-2.5">
            <h1 className="text-[28px] font-bold wrap-anywhere sm:text-[32px]">
              {detail.publisherName}
            </h1>
            <p className="text-xl font-medium break-all text-foreground/75">
              {detail.email}
            </p>
            <PublisherStatusBadges
              status={detail.status}
              publisherStatus={detail.publisherStatus}
            />
          </div>
        </div>

        <hr className="border-foreground/10" />

        <dl className="flex flex-col gap-4.5 text-lg">
          <InfoRow label="Mật khẩu">
            <PasswordBadge hasPassword={detail.hasPassword} />
          </InfoRow>
          <InfoRow label="Gói dịch vụ">
            {detail.subscriptionTier ?? "Free"}
            {detail.planDurationMonths && ` ${detail.planDurationMonths} tháng`}
            {detail.planEndsAt && ` · đến ${formatDateTime(detail.planEndsAt)}`}
          </InfoRow>
          <InfoRow label="Số sách">{detail.bookCount}</InfoRow>
          <InfoRow label="Biên tập viên">
            <span className="flex items-center gap-4">
              {detail.editorCount}
              {isAdmin && (
                <Link
                  to="/admin/publishers/$id/editors"
                  params={{ id }}
                  className="font-bold text-primary hover:underline"
                >
                  Xem danh sách ›
                </Link>
              )}
            </span>
          </InfoRow>
          <InfoRow label="Ngày tạo">{formatDateTime(detail.createdAt)}</InfoRow>
          <InfoRow label="Cập nhật">{formatDateTime(detail.updatedAt)}</InfoRow>
          <InfoRow label="Giới thiệu">
            {detail.description ?? (
              <span className="text-foreground/45">Chưa có giới thiệu</span>
            )}
          </InfoRow>
        </dl>

        <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap">
          {isAdmin && isLocked && (
            <Button
              className={actionButton("primary")}
              onClick={() => setAction("unlock")}
            >
              <LockKeyholeOpen />
              Mở khóa tài khoản
            </Button>
          )}
          {isAdmin && !isLocked && (
            <>
              <Button
                className={actionButton("primary")}
                onClick={() => setAction("reset")}
              >
                <KeyRound />
                Đặt lại mật khẩu
              </Button>
              <Button
                className={actionButton("danger")}
                onClick={() => setAction("lock")}
              >
                <LockKeyhole />
                Khóa tài khoản
              </Button>
            </>
          )}
          {isAdmin && (
            <Button
              className={actionButton("dangerOutline")}
              onClick={() => setAction("delete")}
            >
              <Trash2 />
              Xóa nhà xuất bản
            </Button>
          )}
          {isModerator && isSuspended && (
            <Button
              className={actionButton("primary")}
              onClick={() => setAction("unsuspend")}
            >
              <CircleCheck />
              Bỏ đình chỉ
            </Button>
          )}
          {isModerator && !isSuspended && (
            <Button
              className={actionButton("danger")}
              onClick={() => setAction("suspend")}
            >
              <Ban />
              Đình chỉ
            </Button>
          )}
        </div>
      </section>

      {isSales && (
        <SubscriptionHistory
          publisherId={id}
          publisherName={detail.publisherName}
          onChanged={load}
          onGone={handleGone}
        />
      )}

      {isAdmin && (
        <>
          <NoteConfirmDialog
            {...dialogProps("reset")}
            title="Đặt lại mật khẩu?"
            description={`Mật khẩu hiện tại sẽ hết hiệu lực ngay và nhà xuất bản bị đăng xuất khỏi mọi thiết bị. Mật khẩu mới sẽ được gửi tới ${detail.email}, lý do bên dưới được ghi ở cuối email. Mỗi nhà xuất bản chỉ được đặt lại tối đa 3 lần mỗi ngày.`}
            placeholder="VD: Nhà xuất bản báo không nhận được email đăng nhập"
            confirmLabel="Đặt lại"
            submit={post("reset-password")}
            onDone={() => {
              toast.success(`Đã gửi mật khẩu mới tới ${detail.email}`);
              load();
            }}
          />
          <NoteConfirmDialog
            {...dialogProps("lock")}
            title={`Khóa tài khoản ${detail.publisherName}?`}
            description={`${accounts} sẽ bị khóa và đăng xuất ngay. ${isSuspended ? "" : "Sách và khảo sát vẫn hiển thị với độc giả. "}Nhà xuất bản sẽ nhận email kèm lý do bên dưới.`}
            placeholder="VD: Tài khoản nhà xuất bản bị chiếm, có biên tập viên lạ"
            confirmLabel="Khóa tài khoản"
            kind="danger"
            submit={post("lock")}
            onDone={() => {
              toast.success(`Đã khóa tài khoản ${detail.publisherName}`);
              load();
            }}
          />
          <NoteConfirmDialog
            {...dialogProps("unlock")}
            title={`Mở khóa tài khoản ${detail.publisherName}?`}
            description={`${accounts} sẽ đăng nhập lại được. Nhà xuất bản sẽ nhận email kèm lý do bên dưới.`}
            placeholder="VD: Đã xác minh lại với nhà xuất bản qua điện thoại"
            confirmLabel="Mở khóa tài khoản"
            submit={post("unlock")}
            onDone={() => {
              toast.success(`Đã mở khóa tài khoản ${detail.publisherName}`);
              load();
            }}
          />
          <NoteConfirmDialog
            {...dialogProps("delete")}
            title={`Xóa vĩnh viễn ${detail.publisherName}?`}
            description={`Toàn bộ dữ liệu sẽ bị xóa và không thể khôi phục: tài khoản nhà xuất bản, ${detail.editorCount} biên tập viên, ${detail.bookCount} cuốn sách cùng đánh giá của độc giả, các khảo sát và câu trả lời. Nếu chỉ muốn tạm dừng, hãy dùng Khóa tài khoản.`}
            placeholder="VD: Nhà xuất bản gửi yêu cầu ngừng hoạt động ngày 17/11"
            confirmLabel="Xóa vĩnh viễn"
            kind="danger"
            submit={(note) =>
              api(`/admin/publishers/${id}`, {
                method: "DELETE",
                auth: true,
                silent: true,
                body: { note },
              })
            }
            onDone={() => {
              toast.success(`Đã xóa ${detail.publisherName}`);
              toList();
            }}
          />
        </>
      )}
      {isModerator && (
        <>
          <NoteConfirmDialog
            {...dialogProps("suspend")}
            title={`Đình chỉ ${detail.publisherName}?`}
            description="Độc giả sẽ không xem được sách và khảo sát của nhà xuất bản này. Tài khoản không bị khóa, biên tập viên vẫn quản lý được sách và khảo sát. Nhà xuất bản sẽ nhận email kèm lý do bên dưới."
            placeholder="VD: Nhiều sách của nhà xuất bản vi phạm nội dung"
            confirmLabel="Đình chỉ"
            kind="danger"
            submit={post("suspend")}
            onDone={() => {
              toast.success(`Đã đình chỉ ${detail.publisherName}`);
              load();
            }}
          />
          <NoteConfirmDialog
            {...dialogProps("unsuspend")}
            title={`Bỏ đình chỉ ${detail.publisherName}?`}
            description="Độc giả sẽ xem lại được sách và khảo sát của nhà xuất bản này. Nhà xuất bản sẽ nhận email kèm lý do bên dưới."
            placeholder="VD: Nhà xuất bản đã sửa các sách vi phạm"
            confirmLabel="Bỏ đình chỉ"
            submit={post("unsuspend")}
            onDone={() => {
              toast.success(`Đã bỏ đình chỉ ${detail.publisherName}`);
              load();
            }}
          />
        </>
      )}
    </>
  );
}
