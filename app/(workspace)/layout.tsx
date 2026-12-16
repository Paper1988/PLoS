import type { ReactNode } from "react";

import { StorageGate } from "@/features/desktop/storage-gate";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";

import {
  StudyLoopProvider,
} from "@/features/focus/providers/study-loop-provider";

export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <StorageGate>
      <StudyLoopProvider>
        <div className="flex min-h-dvh">
          <Sidebar />

          <div className="min-w-0 flex-1">
            <Header />

            <main className="mx-auto w-full max-w-7xl px-6 py-8 lg:px-10 lg:py-10">
              {children}
            </main>
          </div>
        </div>
      </StudyLoopProvider>
    </StorageGate>
  );
}
