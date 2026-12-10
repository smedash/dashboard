import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { PhoneFrame } from "./PhoneFrame";
import { VirtualAssistantChat } from "./VirtualAssistantChat";

export const metadata: Metadata = {
  title: "Virtueller Assistent · SG Suite",
};

export default async function VirtualAssistantPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login?callbackUrl=/virtual-assistent");
  }
  return (
    <PhoneFrame>
      <VirtualAssistantChat />
    </PhoneFrame>
  );
}
