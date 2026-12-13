import PDFDocument from 'pdfkit';
export function createInvoice(res,payment) {
 const doc = new PDFDocument({margin:50});
 res.setHeader('Content-Type','application/pdf');
 res.setHeader('Content-Disposition','attachment; filename=unfazed-invoice.pdf');
 doc.pipe(res); doc.fontSize(22).text('UNFAZED',{align:'center'});
 doc.moveDown().fontSize(12).text('Payment invoice');
 doc.text(`Invoice reference: ${payment._id}`);
 doc.text(`Amount: ${payment.currency} ${payment.amount}`);
 doc.text(`Status: ${payment.status}`);
 doc.text('Thank you for choosing Unfazed.'); doc.end();
}
