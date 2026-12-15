import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * "Download my data" (NDPA / GDPR access and portability).
 *
 *   GET /api/account/export
 *
 * The database function `export_my_data` collects everything SetHub holds about
 * the signed-in person; this handler only serialises it as a JSON download.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/account%23your-data", url.origin), 303);

  const { data, error } = await supabase.rpc("export_my_data");
  if (error) {
    return NextResponse.redirect(
      new URL(`/account?data_error=${encodeURIComponent("We couldn't prepare your data. Please try again.")}#your-data`, url.origin),
      303,
    );
  }

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="sethub-my-data-${day}.json"`,
      "Cache-Control": "no-store, private",
    },
  });
}
