import { createFileRoute } from "@tanstack/react-router";
import { MyInfo } from "@/components/my-info";

export const Route = createFileRoute("/publisher/me")({
  head: () => ({ meta: [{ title: "Thông tin của tôi | BookStation" }] }),
  component: MyInfoPage,
});

function MyInfoPage() {
  return (
    <>
      <h1 className="mt-5 mb-5 text-[28px] font-bold sm:mt-7 sm:mb-7 sm:text-[32px]">
        Thông tin của tôi
      </h1>
      <MyInfo />
    </>
  );
}
