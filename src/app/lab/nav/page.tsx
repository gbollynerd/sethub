import { notFound } from "next/navigation";
import { Sidebar } from "@/components/shell/sidebar";
import { BottomNav } from "@/components/shell/bottom-nav";
import { SectionTabs } from "@/components/shell/section-tabs";
import { EventList } from "@/components/lists";
import { EventCoverPicker } from "@/components/events/event-cover-picker";
import { EmptyState, PageHeader } from "@/components/ui";
import { SetLogoSettings } from "@/components/admin/set-logo-settings";
import { SchoolSuggestionReview } from "@/components/platform/school-suggestion-review";
import { PaymentAccountsManager } from "@/components/finance/payment-accounts-manager";
import { PayDuesCard } from "@/components/finance/pay-dues-card";

/**
 * Navigation lab: the real sidebar, phone tab bar and event headers with
 * sample data, for checking menus, icons and focus without a signed-in set.
 * Off unless LAYOUT_LAB=1.
 */
export const dynamic = "force-dynamic";
export const metadata = { title: "Navigation lab", robots: { index: false } };

const day = 86_400_000;
// Stand-in for an uploaded photo (no network needed).
const LAB_PHOTO =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'%3E%3Crect width='300' height='100' fill='%23264653'/%3E%3Ccircle cx='240' cy='30' r='18' fill='%23e9c46a'/%3E%3Cpath d='M0 80 L80 40 L150 75 L220 35 L300 70 V100 H0Z' fill='%232a9d8f'/%3E%3C/svg%3E";
const iso = (d: number) => new Date(Date.now() + d * day).toISOString();

export default function NavLab() {
  if (process.env.LAYOUT_LAB !== "1") notFound();
  const counts = { unread: 3, dues: 1, pending: 2, community: 2, polls: 1, quizzes: 1, events: 1, birthdays: 2, excos: 1, elections: 1, settings: 3 };
  return (
    <div className="flex min-h-dvh lg:min-h-[100lvh]">
      <Sidebar setId="lab" communities={[]} departments={[]} counts={counts} canAdminister permissions={["finance.statements", "finance.dues_manage", "finance.payments_confirm", "finance.expenses_record", "finance.export"]} departmentsEnabled shareInvite={null} canInvite setLabel="Mayflower 2008" />
      <div className="flex min-w-0 flex-1 flex-col">
        <main id="main" className="app-main min-w-0 flex-1 px-4 pt-5 sm:px-7 sm:pt-8 lg:pb-8">
          <SectionTabs setId="lab" canAdminister departmentsEnabled />
          <div className="mx-auto max-w-[76rem] space-y-8 pb-16">
            <section data-testid="dues">
              <PayDuesCard
                setId="lab"
                currency="NGN"
                outstanding={25000}
                awaitingTotal={15000}
                allRecorded={false}
                canManageAccounts={false}
                recordHref="#record"
                showDetailsLink
                unpaid={[
                  { id: "u1", duesId: "d1", title: "Annual dues", periodLabel: "2026", balance: 15000, dueDate: "2026-11-30", overdue: true, awaiting: 15000, accountId: "a1" },
                  { id: "u2", duesId: "d2", title: "Reunion levy", periodLabel: null, balance: 10000, dueDate: "2027-01-31", overdue: false, awaiting: 0, accountId: "a3" },
                ]}
                accounts={[
                  { id: "a1", name: "Main account", kind: "bank", bank_name: "GTBank", account_name: "Mayflower Class of 2008", account_number: "0123456789", currency: "NGN", is_primary: true },
                  { id: "a2", name: "Diaspora account", kind: "bank", bank_name: "Chase", account_name: "Mayflower 2008 Assoc.", account_number: "000123456789", currency: "USD", is_primary: false },
                ]}
                groups={[
                  { account: { id: "a1", name: "Main account", kind: "bank", bank_name: "GTBank", account_name: "Mayflower Class of 2008", account_number: "0123456789", currency: "NGN", is_primary: true },
                    dues: [{ id: "u1", duesId: "d1", title: "Annual dues", periodLabel: "2026", balance: 15000, dueDate: "2026-11-30", overdue: true, awaiting: 15000, accountId: "a1" }], total: 15000 },
                  { account: { id: "a3", name: "Reunion project account", kind: "bank", bank_name: "Access Bank", account_name: "Mayflower 2008 Reunion", account_number: "0987654321", currency: "NGN", is_primary: false },
                    dues: [{ id: "u2", duesId: "d2", title: "Reunion levy", periodLabel: null, balance: 10000, dueDate: "2027-01-31", overdue: false, awaiting: 0, accountId: "a3" }], total: 10000 },
                ]}
              />
            </section>
            <PageHeader eyebrow="Mayflower School, Ikenne · Class of 2008" title="Events" description="Reunions, AGMs and meetups." />
            <section data-testid="events">
              <EventList
                setId="lab"
                items={[
                  { id: "e1", title: "Class of 2008 reunion dinner", starts_at: iso(9), location_name: "Sheraton, Ikeja", is_virtual: false, category: "reunion", going_count: 23, cover_style: "sunset" },
                  { id: "e2", title: "AGM and EXCO handover", starts_at: iso(30), location_name: null, is_virtual: true, category: "agm", going_count: 41, cover_style: "photo", cover_url: LAB_PHOTO, cover_position: { x: 80, y: 30, zoom: 2 } },
                  { id: "e3", title: "Monthly check-in call", starts_at: iso(40), location_name: null, is_virtual: true, category: "meeting", going_count: 5 },
                ]}
              />
            </section>
            <section className="card p-5" data-testid="cover-picker">
              <EventCoverPicker setId="lab" eventId="lab" initialStyle="photo" initialUrl={LAB_PHOTO} initialPosition={{ x: 70, y: 30, zoom: 1.4 }} />
            </section>
            <section className="card p-5" data-testid="logo-settings">
              <SetLogoSettings setId="lab" schoolName="Mayflower School, Ikenne" initialSetLogo={null} initialSchoolLogo={LAB_PHOTO} initialChoice="school" />
            </section>
            <section data-testid="accounts">
              <PaymentAccountsManager
                setId="lab"
                currency="NGN"
                accounts={[
                  { id: "a1", name: "Main account", kind: "bank", bank_name: null, account_name: null, account_number: null, currency: "NGN", is_primary: true, is_active: true },
                  { id: "a2", name: "Diaspora account", kind: "bank", bank_name: "Chase", account_name: "Mayflower 2008 Assoc.", account_number: "000123456789", currency: "USD", is_primary: false, is_active: true },
                ]}
              />
            </section>
            <section className="card p-5" data-testid="school-suggestion">
              <SchoolSuggestionReview
                suggestion={{ id: "lab", name: "Kings College Lagos", type: "secondary_school", city: "Lagos", state: "Lagos", country: "Nigeria", website: "https://kingscollege.edu.ng", foundedYear: 1909, notes: "Boys only. Has six houses.", submittedBy: "Ada Tester · ada@example.com", submittedOn: "20 Aug 2026" }}
                similar={[{ id: "k", name: "Kings College, Lagos", city: "Lagos Island", state: "Lagos", type: "secondary_school" }]}
              />
            </section>
            <EmptyState icon="cake" title="No birthdays this week" description="Members choose whether their birthday is shown." />
          </div>
        </main>
      </div>
      <BottomNav setId="lab" setName="Mayflower 2008" counts={counts} canAdminister permissions={["finance.statements", "finance.dues_manage"]} departmentsEnabled shareInvite={null} canInvite />
    </div>
  );
}
