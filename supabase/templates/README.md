# SetHub auth emails

Branded Supabase Auth email templates (brand book: cream ground, lock-up, one
white card, one teal button, sentence case, no exclamation marks). The lock-up
image is served from `public/brand/email-lockup.png` via `{{ .SiteURL }}`, so
it follows the Site URL set in Supabase.

Paste each file into Supabase → Authentication → Emails → Templates:

| Template in Supabase | File | Subject |
| --- | --- | --- |
| Confirm signup | `confirmation.html` | Confirm your email for SetHub |
| Invite user | `invite.html` | You’re invited to SetHub |
| Magic link | `magic_link.html` | Your SetHub sign-in link |
| Change email address | `email_change.html` | Confirm your new email for SetHub |
| Reset password | `recovery.html` | Reset your SetHub password |

Send them from your own domain (custom SMTP, e.g. Resend or Postmark on
`mail.joinsethub.com`) so they don’t land in spam.
