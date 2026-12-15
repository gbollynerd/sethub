import { ConfirmForm, SubmitButton, TextArea } from "@/components/forms";
import { Card, SectionHeader } from "@/components/ui";

/**
 * Account → "Your data": download everything, or delete the account with a
 * 30-day grace period (anonymised by the database afterwards; see 0083).
 */
export function YourData({
  scheduledFor,
  error,
  requestDeletion,
  cancelDeletion,
}: {
  scheduledFor: string | null;
  error?: string | null;
  requestDeletion: (formData: FormData) => Promise<void>;
  cancelDeletion: (formData: FormData) => Promise<void>;
}) {
  const when = scheduledFor
    ? new Date(scheduledFor).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <Card className="mt-6">
      <span id="your-data" className="block scroll-mt-24" aria-hidden="true" />
      <SectionHeader title="Your data" hint="Get a copy of everything SetHub holds about you, or delete your account" />

      {error ? (
        <p role="alert" className="mb-4 rounded-[var(--radius-sm)] bg-[var(--color-critical-soft)] px-3.5 py-2.5 text-sm text-[var(--color-critical-ink)]">
          {error}
        </p>
      ) : null}

      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--color-ink)]">Download my data</h3>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              Your profile, privacy choices, set memberships, messages, payments and more, as one file.
            </p>
          </div>
          <a href="/api/account/export" className="btn btn-quiet btn-sm" download>
            Download
          </a>
        </div>

        <div className="border-t border-[var(--color-line)] pt-6">
          {when ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[var(--color-critical-ink)]">Your account will be deleted on {when}</h3>
                <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                  Until then you can change your mind. After that date your details are wiped and you leave every set.
                </p>
              </div>
              <form action={cancelDeletion}>
                <SubmitButton className="btn btn-primary btn-sm" pendingLabel="Keeping…">Keep my account</SubmitButton>
              </form>
            </div>
          ) : (
            <ConfirmForm
              action={requestDeletion}
              confirm={{
                title: "Delete your account?",
                message:
                  "Your account will be deleted in 30 days. Until then you can sign in and cancel. After that your name, photo, contact details and profile are wiped, you leave every set, and you can't sign in again. Payments and messages stay in your sets' records as “Former member”.",
                confirmLabel: "Delete my account",
                tone: "danger",
              }}
              className="space-y-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-[var(--color-ink)]">Delete my account</h3>
                <p className="mt-0.5 text-sm text-[var(--color-muted)]">
                  You get 30 days to change your mind. If you run a set, hand it over to another member first.
                </p>
              </div>
              <TextArea label="Why are you leaving? (optional)" name="reason" rows={2} />
              <SubmitButton
                className="btn btn-quiet btn-sm text-[var(--color-critical-ink)] hover:bg-[var(--color-critical-soft)]"
                pendingLabel="Scheduling…"
              >
                Delete my account
              </SubmitButton>
            </ConfirmForm>
          )}
        </div>
      </div>
    </Card>
  );
}
