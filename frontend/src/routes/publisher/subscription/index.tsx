import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { SubscriptionPage } from "./-subscription-page";

export const Route = createFileRoute("/publisher/subscription/")({
  // Chỉ chủ NXB (lịch sử có giá thực thu): biên tập viên mở link thẳng thì về trang đầu khu
  beforeLoad: () => {
    if (getRole() !== "publisher") {
      throw redirect({ to: "/publisher" });
    }
  },
  head: () => ({ meta: [{ title: "Gói hội viên | BookStation" }] }),
  component: SubscriptionPage,
});
