import PDFDocument from 'pdfkit';

function money(amount, currency = 'INR') {
  const value = Number(amount || 0);

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function dateLabel(value) {
  if (!value) return 'Not available';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  }).format(date);
}

function itemDescription(payment) {
  const snapshot = payment.metadata?.packageSnapshot;

  if (payment.purpose === 'package') {
    if (snapshot?.name) {
      return `${snapshot.name} package (${snapshot.sessions || '?'} sessions, ${snapshot.validityDays || '?'} days validity)`;
    }

    return 'Therapy session package';
  }

  if (payment.purpose === 'session') {
    const session = payment.session_id;

    if (session?.startsAt) {
      return `Therapy session - ${dateLabel(session.startsAt)} (${session.duration || '?'} minutes)`;
    }

    return 'Therapy session';
  }

  return 'Manual payment';
}

export function createInvoice(res, payment) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 52,
    info: {
      Title: 'Unfazed Payment Invoice',
      Author: 'Unfazed'
    }
  });

  const currency = payment.currency || 'INR';
  const therapist = payment.therapist_id || {};
  const client = payment.client_id || {};
  const reference = String(payment._id);
  const invoiceNumber = `UNF-${reference.slice(-10).toUpperCase()}`;
  const issueDate = payment.createdAt || new Date();
  const itemAmount = Number(
    payment.net_amount || Math.max(0, payment.amount - payment.platform_fee)
  );
  const platformFee = Number(payment.platform_fee || 0);
  const total = Number(payment.amount || itemAmount + platformFee);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="unfazed-invoice-${reference.slice(-8)}.pdf"`
  );
  res.setHeader('Cache-Control', 'private, no-store');

  doc.on('error', error => {
    console.error('Invoice PDF generation error:', error);
    if (!res.headersSent) res.status(500);
    if (!res.destroyed) res.destroy(error);
  });

  doc.pipe(res);

  const left = 52;
  const right = 543;

  doc
    .font('Helvetica-Bold')
    .fontSize(25)
    .fillColor('#343039')
    .text('UNFAZED', left, 52);

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#77717A')
    .text('PAYMENT INVOICE', left, 83);

  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor('#343039')
    .text('INVOICE', 365, 52, { width: 178, align: 'right' });

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#55515A')
    .text(`Invoice no: ${invoiceNumber}`, 330, 83, {
      width: 213,
      align: 'right'
    })
    .text(`Issued: ${dateLabel(issueDate)}`, 330, 98, {
      width: 213,
      align: 'right'
    });

  doc
    .moveTo(left, 125)
    .lineTo(right, 125)
    .lineWidth(1)
    .strokeColor('#E5DFE4')
    .stroke();

  let y = 145;

  doc.font('Helvetica-Bold').fontSize(10).fillColor('#343039');
  doc.text('FROM', left, y);
  doc.text('BILL TO', 310, y);

  y += 20;

  doc.font('Helvetica-Bold').fontSize(11).fillColor('#343039');
  doc.text(therapist.name || 'Therapist', left, y, { width: 220 });
  doc.text(client.name || 'Client', 310, y, { width: 220 });

  y += 18;

  doc.font('Helvetica').fontSize(9).fillColor('#625D66');
  doc.text(therapist.email || '', left, y, { width: 220 });
  doc.text(client.email || '', 310, y, { width: 220 });

  y += 15;

  if (therapist.location) {
    doc.text(therapist.location, left, y, { width: 220 });
  }

  if (client.phone) {
    doc.text(`Phone: ${client.phone}`, 310, y, { width: 220 });
  }

  y += 38;

  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#343039')
    .text('PAYMENT DETAILS', left, y);

  y += 22;

  doc
    .rect(left, y, right - left, 28)
    .fill('#F3EFF2');

  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor('#343039')
    .text('DESCRIPTION', left + 10, y + 9)
    .text('AMOUNT', 425, y + 9, { width: 108, align: 'right' });

  y += 39;

  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#343039')
    .text(itemDescription(payment), left + 10, y, {
      width: 350
    })
    .text(money(itemAmount, currency), 425, y, {
      width: 108,
      align: 'right'
    });

  y += 28;

  doc
    .moveTo(left, y)
    .lineTo(right, y)
    .strokeColor('#E5DFE4')
    .stroke();

  y += 17;

  doc.font('Helvetica').fontSize(10).fillColor('#625D66');
  doc.text('Item subtotal', 330, y);
  doc.text(money(itemAmount, currency), 425, y, {
    width: 108,
    align: 'right'
  });

  y += 22;

  doc.text('Platform fee', 330, y);
  doc.text(money(platformFee, currency), 425, y, {
    width: 108,
    align: 'right'
  });

  y += 22;

  doc
    .moveTo(330, y)
    .lineTo(right, y)
    .strokeColor('#E5DFE4')
    .stroke();

  y += 13;

  doc.font('Helvetica-Bold').fontSize(12).fillColor('#343039');
  doc.text('TOTAL', 330, y);
  doc.text(money(total, currency), 425, y, {
    width: 108,
    align: 'right'
  });

  y += 42;

  doc.font('Helvetica-Bold').fontSize(10).fillColor('#343039');
  doc.text('TRANSACTION INFORMATION', left, y);

  y += 20;

  const details = [
    ['Payment reference', reference],
    ['Payment method', payment.metadata?.paymentMethod || payment.gateway || 'Not available'],
    ['Payment status', String(payment.status || 'unknown').toUpperCase()],
    ['Transaction ID', payment.gateway_transaction_id || 'Not available'],
    ['Paid on', dateLabel(payment.paidAt)]
  ];

  details.forEach(([label, value]) => {
    doc.font('Helvetica').fontSize(9).fillColor('#625D66');
    doc.text(label, left, y, { width: 135 });

    doc.font('Helvetica').fontSize(9).fillColor('#343039');
    doc.text(String(value), 190, y, { width: 350 });

    y += 18;
  });

  y += 22;

  doc
    .moveTo(left, y)
    .lineTo(right, y)
    .strokeColor('#E5DFE4')
    .stroke();

  y += 18;

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#77717A')
    .text(
      'This document records the payment information stored by Unfazed. It is not a GST tax invoice. No tax registration details have been provided.',
      left,
      y,
      { width: right - left, align: 'left' }
    );

  y += 42;

  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#343039')
    .text('Thank you for choosing Unfazed.', left, y, {
      width: right - left,
      align: 'center'
    });

  doc.end();
}
