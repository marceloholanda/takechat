"use client";

import BottomNav from "@/components/bottom-nav";
import MainMenu from "@/components/main-menu";
import TopBar from "@/components/top-bar";
import { useRef } from "react";

interface DashboardShellProps {
  children: React.ReactNode;
  workspaceName: string;
  instagramUsername: string | null;
  instagramAccountCount: number;
}

export default function DashboardShell({
  children,
  workspaceName,
  instagramUsername,
  instagramAccountCount,
}: DashboardShellProps) {
  // A native dialog keeps the focus inside, closes with Escape and gives the
  // focus back to the button that opened it.
  const menu = useRef<HTMLDialogElement>(null);
  const openMenu = () => menu.current?.showModal();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <TopBar
        onMenuClick={openMenu}
        instagramUsername={instagramUsername}
        instagramAccountCount={instagramAccountCount}
      />
      <main
        // overflow-x-clip: a wide child must not drag the page sideways on a
        // phone. clip, not hidden, so sticky blocks inside keep working.
        className="w-full flex-1 overflow-x-clip px-5 pb-10 pt-5 lg:px-6"
      >
        {children}
      </main>
      <BottomNav onMenuClick={openMenu} />
      <MainMenu ref={menu} workspaceName={workspaceName} />
    </div>
  );
}
