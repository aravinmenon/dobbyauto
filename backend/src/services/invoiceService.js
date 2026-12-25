const db = require('../config/db');
const { whatsappDeepLink, smsDeepLink, notifyPhone, publicNotifyResult } = require('./notifyService');
const { mailtoLink, sendEmail, isValidEmail } = require('./emailService');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadTripInvoice(tripId) {
  const { rows } = await db.query('SELECT * FROM trips WHERE id = $1', [tripId]);
  const trip = rows[0];
  if (!trip) return null;

  const custRes = await db.query('SELECT id, name, phone, email FROM users WHERE id = $1', [trip.customer_id]);
  const drvRes = trip.driver_id
    ? await db.query('SELECT id, name, phone, email FROM users WHERE id = $1', [trip.driver_id])
    : { rows: [] };
  const drvProfRes = trip.driver_id
    ? await db.query('SELECT * FROM drivers WHERE user_id = $1', [trip.driver_id])
    : { rows: [] };

  const subtotal = Number(trip.final_fare || trip.estimated_fare || 0) + Number(trip.discount_amount || 0);
  const discount = Number(trip.discount_amount || 0);
  const total = Math.max(0, subtotal - discount) + Number(trip.tip_amount || 0);
  const customer = custRes.rows[0] || null;

  const invoice = {
    invoiceNumber: trip.invoice_number || `INV-${String(trip.id).slice(0, 8).toUpperCase()}`,
    issuedAt: trip.completed_at || trip.created_at,
    tripId: trip.id,
    status: trip.status,
    vehicleType: trip.vehicle_type,
    tripType: trip.trip_type,
    pickupAddress: trip.pickup_address,
    dropAddress: trip.drop_address,
    distanceKm: Number(trip.estimated_km || 0),
    paymentMethod: trip.payment_method,
    couponCode: trip.coupon_code || null,
    subtotal,
    discount,
    tipAmount: Number(trip.tip_amount || 0),
    total,
    currency: 'INR',
    customer,
    driver: drvRes.rows[0]
      ? {
          ...drvRes.rows[0],
          vehicleNumber: drvProfRes.rows[0]?.vehicle_number || null,
          vehicleModel: drvProfRes.rows[0]?.vehicle_model || null,
        }
      : null,
  };

  invoice.text = invoiceText(invoice);
  invoice.html = invoiceHtml(invoice);
  invoice.share = invoiceShareLinks(invoice, trip.rider_phone);
  return { trip, invoice };
}

function invoiceText(invoice) {
  const lines = [
    'TN RIDE INVOICE',
    `Invoice: ${invoice.invoiceNumber}`,
    `Status: ${String(invoice.status || '').toUpperCase()}`,
    `From: ${invoice.pickupAddress}`,
    `To: ${invoice.dropAddress}`,
    `Vehicle: ${String(invoice.vehicleType || '').toUpperCase()} (${invoice.tripType})`,
    `Distance: ${invoice.distanceKm} km`,
    invoice.driver ? `Driver: ${invoice.driver.name} (${invoice.driver.vehicleNumber || 'vehicle'})` : null,
    `Trip fare: Rs.${invoice.subtotal}`,
    invoice.discount > 0 ? `Coupon ${invoice.couponCode}: -Rs.${invoice.discount}` : null,
    invoice.tipAmount > 0 ? `Driver tip: Rs.${invoice.tipAmount}` : null,
    `Total: Rs.${invoice.total}`,
    `Payment: ${String(invoice.paymentMethod || 'cash').toUpperCase()}`,
    'Thank you for riding with TN Ride.',
  ];
  return lines.filter(Boolean).join('\n');
}

function invoiceHtml(invoice) {
  return `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#111827">
  <h2 style="margin:0 0 8px">TN RIDE INVOICE</h2>
  <p style="margin:0 0 12px;color:#6b7280">${escapeHtml(invoice.invoiceNumber)}</p>
  <p><b>From:</b> ${escapeHtml(invoice.pickupAddress)}<br/>
     <b>To:</b> ${escapeHtml(invoice.dropAddress)}<br/>
     <b>Vehicle:</b> ${escapeHtml(String(invoice.vehicleType || '').toUpperCase())} (${escapeHtml(invoice.tripType)})<br/>
     <b>Distance:</b> ${escapeHtml(invoice.distanceKm)} km</p>
  <p><b>Trip fare:</b> Rs.${escapeHtml(invoice.subtotal)}<br/>
     ${invoice.discount > 0 ? `<b>Coupon:</b> -Rs.${escapeHtml(invoice.discount)}<br/>` : ''}
     ${invoice.tipAmount > 0 ? `<b>Tip:</b> Rs.${escapeHtml(invoice.tipAmount)}<br/>` : ''}
     <b>Total:</b> Rs.${escapeHtml(invoice.total)}<br/>
     <b>Payment:</b> ${escapeHtml(String(invoice.paymentMethod || 'cash').toUpperCase())}</p>
  <p>Thank you for riding with TN Ride.</p>
</body></html>`;
}

function invoiceShareLinks(invoice, fallbackPhone) {
  const text = invoice.text || invoiceText(invoice);
  const phone = invoice.customer?.phone || fallbackPhone;
  const email = invoice.customer?.email;
  return {
    text,
    whatsappLink: phone ? whatsappDeepLink(phone, text) : '',
    smsLink: phone ? smsDeepLink(phone, text) : '',
    mailtoLink: email ? mailtoLink(email, `TN Ride invoice ${invoice.invoiceNumber}`, text) : '',
  };
}

async function sendTripInvoice(tripId, { email, phone, channels } = {}) {
  const loaded = await loadTripInvoice(tripId);
  if (!loaded) return { error: 'Trip not found', status: 404 };

  const invoice = loaded.invoice;
  const targetEmail = isValidEmail(email) ? email : invoice.customer?.email;
  const targetPhone = phone || invoice.customer?.phone || loaded.trip.rider_phone;
  const wanted = Array.isArray(channels) && channels.length ? channels : ['email', 'sms', 'whatsapp'];
  const subject = `TN Ride invoice ${invoice.invoiceNumber}`;
  const result = {
    invoiceNumber: invoice.invoiceNumber,
    email: null,
    sms: null,
    whatsapp: null,
    share: invoiceShareLinks(
      { ...invoice, customer: { ...invoice.customer, email: targetEmail, phone: targetPhone } },
      targetPhone
    ),
  };

  if (wanted.includes('email')) {
    if (!isValidEmail(targetEmail)) {
      result.email = { ok: false, provider: 'none', error: 'Add an email in Profile to send the bill' };
    } else {
      result.email = await sendEmail({
        to: targetEmail,
        subject,
        text: invoice.text,
        html: invoice.html,
      });
    }
  }

  if (targetPhone && (wanted.includes('sms') || wanted.includes('whatsapp'))) {
    const sent = await notifyPhone(targetPhone, invoice.text);
    const pub = publicNotifyResult(sent, { includeLinks: true });
    if (wanted.includes('sms')) result.sms = { ok: pub.smsOk, provider: pub.smsProvider, error: pub.smsError };
    if (wanted.includes('whatsapp')) {
      result.whatsapp = { ok: pub.whatsappOk, provider: pub.whatsappProvider, error: pub.whatsappError };
    }
  }

  const delivered = Boolean(result.email?.ok || result.sms?.ok || result.whatsapp?.ok);
  return {
    status: 200,
    delivered,
    invoice,
    send: result,
  };
}

module.exports = {
  loadTripInvoice,
  invoiceText,
  invoiceHtml,
  sendTripInvoice,
};
