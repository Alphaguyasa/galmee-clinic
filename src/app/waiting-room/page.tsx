import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { WaitingRoomScreen } from "@/components/waiting-room-screen";
import { waitingRoom } from "@/lib/waiting-room";
import { getSession } from "@/server/dal/session";
import { canRunQueue, getNowServing, getTodayQueue } from "@/server/dal/visits";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("waitingRoom"))("title") };
}

/** For a screen everyone in the waiting room sees: only queue numbers leave the server, no names. */
export default async function WaitingRoomPage() {
  const { tenant } = await getSession();
  if (!(await canRunQueue())) redirect("/");
  const [queue, serving] = await Promise.all([getTodayQueue(), getNowServing()]);
  return <WaitingRoomScreen clinic={tenant.name} {...waitingRoom(queue, serving)} />;
}
