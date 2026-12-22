"use client";

import Link from "next/link";
import { useState } from "react";
import { IconShield } from "@/components/icons";
import { ReportDialog } from "@/components/moderation/report-dialog";

/** "Report" on a classmate's profile: goes privately to the set's moderators. */
export function ReportMemberButton({
  setId,
  membershipId,
  name,
  runsSet,
}: {
  setId: string;
  membershipId: string;
  name: string;
  /** They own the set, so the SetHub team is the better place to go. */
  runsSet: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet btn-sm" aria-haspopup="dialog">
        <IconShield size={14} /> Report {name.split(" ")[0]}
      </button>
      {open ? (
        <ReportDialog
          setId={setId}
          targetType="member"
          targetId={membershipId}
          targetLabel={`Report ${name}`}
          note={
            runsSet ? (
              <>
                {name.split(" ")[0]} runs this set. If the problem is with how it&apos;s run,{" "}
                <Link href={`/sets/${setId}/report`} className="link">tell the SetHub team</Link> instead.
              </>
            ) : null
          }
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
