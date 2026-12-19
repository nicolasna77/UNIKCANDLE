"use server";

import OrderConfirmationEmail from "@/emails/confirm-orders";
import ShippingNotificationEmail from "@/emails/shipping-notification";
import { Order } from "@/types/order";
import { render } from "@react-email/render";
import { sendMail } from "./mailer";

export const sendConfirmationEmail = async (order: Order) => {
  if (!order.user) {
    throw new Error("Utilisateur non trouvé dans la commande");
  }

  const html = await render(
    OrderConfirmationEmail({
      order,
      userName: order.user.name,
      userEmail: order.user.email,
    })
  );

  await sendMail({
    to: order.user.email,
    subject: "Confirmation de votre commande UnikCandle",
    html,
  });
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

/**
 * Prévient la boutique qu'une nouvelle commande est arrivée.
 * Envoyé directement à l'adresse Gmail (la redirection depuis la boîte OVH
 * n'est pas fiable). Destinataires modifiables via ORDER_NOTIFICATION_EMAILS
 * (adresses séparées par des virgules).
 */
export const sendNewOrderAdminEmail = async (order: {
  id: string;
  total: number;
  customerName: string;
  customerEmail: string;
  items: {
    name: string;
    scentName: string;
    quantity: number;
    price: number;
    message: string;
    engravingText?: string | null;
  }[];
  shippingAddress?: {
    name: string | null;
    street: string;
    zipCode: string;
    city: string;
    country: string;
    phone?: string | null;
  } | null;
}) => {
  const recipients = (process.env.ORDER_NOTIFICATION_EMAILS ?? "unikcandle@gmail.com")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (recipients.length === 0) return;

  const euro = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
  const rows = order.items
    .map(
      (i) => `<tr>
        <td style="padding:6px;border-bottom:1px solid #eee">${escapeHtml(i.name)}<br><small>${escapeHtml(i.scentName)} · ${escapeHtml(i.message)}${i.engravingText ? ` · Gravure : « ${escapeHtml(i.engravingText)} »` : ""}</small></td>
        <td style="padding:6px;border-bottom:1px solid #eee;text-align:center">${i.quantity}</td>
        <td style="padding:6px;border-bottom:1px solid #eee;text-align:right">${euro(i.price * i.quantity)}</td>
      </tr>`
    )
    .join("");
  const a = order.shippingAddress;
  const address = a
    ? `${escapeHtml(a.name ?? "")}<br>${escapeHtml(a.street)}<br>${escapeHtml(a.zipCode)} ${escapeHtml(a.city)} (${escapeHtml(a.country)})${a.phone ? `<br>Tél. ${escapeHtml(a.phone)}` : ""}`
    : "Non renseignée";
  const siteUrl = process.env.BETTER_AUTH_URL ?? "https://www.unikcandle.com";

  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;color:#222">
    <h2>🕯️ Nouvelle commande : ${euro(order.total)}</h2>
    <p><strong>Client :</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerEmail)})<br>
    <strong>Commande :</strong> #${escapeHtml(order.id.slice(-8).toUpperCase())}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      <tr><th style="text-align:left;padding:6px">Article</th><th style="padding:6px">Qté</th><th style="text-align:right;padding:6px">Prix</th></tr>
      ${rows}
    </table>
    <p><strong>Livraison :</strong><br>${address}</p>
    <p><a href="${siteUrl}/fr/admin/orders">Voir les commandes dans l'admin</a></p>
  </div>`;

  await sendMail({
    to: recipients,
    replyTo: order.customerEmail || undefined,
    subject: `Nouvelle commande UnikCandle : ${euro(order.total)} (${order.customerName})`,
    html,
  });
};

export const sendShippingNotificationEmail = async (params: {
  userName: string;
  userEmail: string;
  orderId: string;
  trackingNumber: string;
  trackingUrl: string;
  statusMessage: string;
  isDelivered: boolean;
}) => {
  const html = await render(ShippingNotificationEmail(params));
  const subject = params.isDelivered
    ? "Votre colis UNIKCANDLE a été livré !"
    : "Votre colis UNIKCANDLE est en route !";

  await sendMail({
    to: params.userEmail,
    subject,
    html,
  });
};
