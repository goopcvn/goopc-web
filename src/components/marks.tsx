import { STATUS_LABEL, type Status } from "@/content/schema";

/** Solid = in force, half = passed or ordered, hollow = draft or proposed. Always next to the word. */
export function Mark({ status }: { status: Status }) {
  return (
    <svg className="px-mark mark" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
      {status === "in_force" ? <circle cx="22" cy="22" r="20" fill="currentColor" /> : status === "info" ? (
        <circle cx="22" cy="22" r="8" fill="currentColor" />
      ) : (
        <>
          <circle cx="22" cy="22" r="16.5" fill="none" stroke="currentColor" strokeWidth="7" />
          {(status === "passed" || status === "ordered") && <path fill="currentColor" d="M22 2a20 20 0 0 0 0 40z" />}
        </>
      )}
    </svg>
  );
}

export const StatusTag = ({ status }: { status: Status }) => (
  <span className="px-status-tag status"><Mark status={status} />{STATUS_LABEL[status]}</span>
);
