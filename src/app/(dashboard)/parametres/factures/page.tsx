import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";

export const metadata: Metadata = {
  title: "Factures",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

interface InvoiceRow {
  id: string;
  invoice_number: string;
  pdf_url: string | null;
  issued_at: string;
  legal_mention: string;
  payments: { amount_cents: number; currency: string; plan: string | null } | null;
}

export default async function FacturesPage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/parametres/factures");

  // RLS ("own_invoices_select") restreint déjà aux factures dont le payment
  // rattaché appartient à auth.uid() — pas de .eq(user_id) nécessaire ni
  // possible ici (invoices n'a pas de colonne user_id, jointure via payment_id).
  const { data: rows } = await supabase
    .from("invoices")
    .select("id, invoice_number, pdf_url, issued_at, legal_mention, payments(amount_cents, currency, plan)")
    .order("issued_at", { ascending: false });

  const invoices = (rows ?? []) as unknown as InvoiceRow[];

  return (
    <main className="min-h-screen bg-[var(--background)] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/parametres"
          className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          ← Paramètres
        </Link>
        <h1 className="font-semibold text-4xl text-[var(--foreground)] mt-3 mb-8">Factures</h1>

        {invoices.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Aucune facture pour le moment. Une facture est émise à chaque paiement réussi.
          </p>
        ) : (
          <ul className="glass rounded-[var(--radius-lg)] divide-y divide-[var(--border)]">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-[var(--foreground)]">{invoice.invoice_number}</p>
                  <p className="text-xs text-[var(--muted)] mt-1">
                    {new Date(invoice.issued_at).toLocaleDateString("fr-FR", {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                    })}
                    {invoice.payments &&
                      ` · ${(invoice.payments.amount_cents / 100).toFixed(2).replace(".", ",")} €`}
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-1">{invoice.legal_mention}</p>
                </div>
                {invoice.pdf_url && (
                  <a
                    href={invoice.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-[var(--primary-text)] underline shrink-0"
                    data-testid={`invoice-pdf-${invoice.invoice_number}`}
                  >
                    Télécharger
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
