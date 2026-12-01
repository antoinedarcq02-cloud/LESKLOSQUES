import { authorize, respond } from "../../_lib/admin-auth.js";
import { normalize as normalizeQuote } from "./quotes.js";
import { parseInvoice } from "../../_lib/invoice-core.js";
import { createQuotePdf } from "../../_lib/quote-pdf.js";
import { createInvoicePdf } from "../../_lib/invoice-pdf.js";

// Aperçu éphémère : aucune écriture D1, aucun numéro, aucun e-mail,
// aucune émission ou finalisation. L'utilisateur doit être connecté.
export async function onRequestPost(context) {
  const auth = await authorize(context, true);
  if (auth.error) return auth.error;
  try {
    const length = Number(context.request.headers.get("content-length") || 0);
    if (length > 30000) return respond({ error: "Le contenu est trop long." }, 413);
    const raw = await context.request.text();
    if (raw.length > 30000) return respond({ error: "Le contenu est trop long." }, 413);
    let body;
    try { body = JSON.parse(raw); }
    catch { return respond({ error: "Demande d'aperçu invalide." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        (body.kind !== "quote" && body.kind !== "invoice"))
      return respond({ error: "Type de document invalide." }, 400);

    const data = body.kind === "quote"
      ? normalizeQuote(body.data) : parseInvoice(body.data);
    const doc = { number: null, status: "brouillon", data };
    const pdf = body.kind === "quote"
      ? createQuotePdf(doc, { preview: true })
      : createInvoicePdf(doc, { preview: true });
    const name = body.kind === "quote" ? "DEVIS" : "FACTURE";
    return new Response(pdf, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="APERCU-' + name + '-NON-ENREGISTRE.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, noarchive"
      }
    });
  } catch (error) {
    const message = String(error?.message || "");
    if (/^(Informations|Format de champ|Informations de prix|Adresse e-mail|Date invalide|Heure |Prévois|Vérifie|Le montant|Champ incorrect|Choisis|12 prestations|Montant total|Mode de prix)/.test(message))
      return respond({ error: message }, 400);
    console.warn("Erreur aperçu document non enregistré", message);
    return respond({ error: "Impossible de préparer cet aperçu PDF." }, 503);
  }
}
