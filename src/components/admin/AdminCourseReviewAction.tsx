"use client";

import { useRef, useState, type FormEvent } from "react";
import { AcademyConfirmDialog } from "@/components/ui/academy-overlay";

type Props = { courseId: string; action: "review" | "approve" | "reject"; disabled?: boolean; label: string };

export function AdminCourseReviewAction({ courseId, action, disabled = false, label }: Props) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const descriptions = {
    review: "Move this submitted course into the formal review queue. This does not publish the course.",
    approve: "This will approve the course and publish it to the Academy catalogue. Confirm that the course content meets the Academy standard.",
    reject: "Reject this course submission. The decision will be recorded for the instructor. Ensure the rejection reason is specific and actionable.",
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    if (confirmedRef.current) { confirmedRef.current = false; return; }
    event.preventDefault();
    setOpen(true);
  }
  function confirm() {
    confirmedRef.current = true;
    setOpen(false);
    formRef.current?.submit();
  }
  return <>
    <form ref={formRef} action="/api/admin/courses/review" method="post" onSubmit={submit} className={action === "reject" ? "flex flex-wrap gap-2" : undefined}>
      <input type="hidden" name="courseId" value={courseId}/>
      <input type="hidden" name="action" value={action}/>
      {action === "reject" && <input name="reason" required minLength={5} maxLength={1000} aria-label="Rejection reason" placeholder="Reason required to reject" className="w-44 rounded-lg border border-[#e8e3d9] px-3 py-2 text-[10px]"/>}
      <button disabled={disabled} className={`rounded-lg px-3 py-2 text-[10px] font-bold disabled:cursor-not-allowed disabled:opacity-40 ${action === "approve" ? "bg-[#d7b66f] text-[#211b10]" : action === "reject" ? "border border-[#ead6d2] text-[#a34e42]" : "border border-[#e5dfd1]"}`}>{label}</button>
    </form>
    <AcademyConfirmDialog open={open} onClose={()=>setOpen(false)} onConfirm={confirm}
      title={action === "approve" ? "Approve and publish this course?" : action === "reject" ? "Reject this course submission?" : "Move course into review?"}
      description={descriptions[action]} confirmLabel={action === "approve" ? "Approve & publish" : action === "reject" ? "Confirm rejection" : "Move to review"} tone={action === "reject" ? "danger" : "neutral"}/>
  </>;
}
