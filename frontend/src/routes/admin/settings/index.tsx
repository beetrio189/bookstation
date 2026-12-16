import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "./-settings-page";

export const Route = createFileRoute("/admin/settings/")({
  head: () => ({ meta: [{ title: "Cài đặt | BookStation" }] }),
  component: SettingsPage,
});
