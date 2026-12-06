"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

export function InstructorCreateDrawer({ title, description, triggerLabel, children }: {
  title: string; description: string; triggerLabel: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={()=>setOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#d7b66f] px-4 py-2.5 text-xs font-extrabold text-[#211b10] hover:bg-[#e2c77f]">
      <Plus size={14}/>{triggerLabel}
    </button>
    <AcademyOverlay open={open} onClose={()=>setOpen(false)} title={title} description={description} variant="drawer">
      {children}
    </AcademyOverlay>
  </>;
}
