import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { INVOICE_ISSUER } from "@/lib/invoice/constants";
import {
  formatInvoiceDate,
  formatLessonDate,
  formatQuantity,
  gstFromInclusive,
  invoiceSubtotal,
  lineTotal,
  money,
} from "@/lib/invoice/math";
import type { InvoiceDraft, InvoiceLineItem } from "@/lib/invoice/types";

const GREEN = "#014421";
const INK = "#1C1917";
const MUTED = "#78716C";
const LINE = "#E7E5E4";
const WASH = "#F5F5F4";

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 44,
    paddingHorizontal: 42,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: INK,
  },
  topBar: {
    height: 4,
    backgroundColor: GREEN,
    marginBottom: 22,
    marginHorizontal: -42,
    marginTop: -40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 22,
  },
  brandBlock: {
    width: "58%",
    paddingRight: 12,
  },
  brandName: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    color: GREEN,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  issuerLine: {
    fontSize: 9,
    color: MUTED,
    lineHeight: 1.45,
  },
  titleBlock: {
    width: "40%",
    alignItems: "flex-end",
  },
  title: {
    fontSize: 22,
    fontFamily: "Helvetica-Bold",
    color: GREEN,
    marginBottom: 8,
  },
  invoiceNo: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: INK,
  },
  invoiceNoLabel: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: MUTED,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: "row",
    marginBottom: 18,
  },
  card: {
    flex: 1,
    backgroundColor: WASH,
    borderRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: LINE,
    marginRight: 8,
  },
  cardLast: {
    marginRight: 0,
  },
  cardLabel: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: MUTED,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  cardValue: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: INK,
  },
  cardSub: {
    fontSize: 9,
    color: MUTED,
    marginTop: 2,
  },
  table: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 6,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: GREEN,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  th: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: "row",
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: LINE,
    alignItems: "flex-start",
  },
  rowAlt: {
    backgroundColor: "#FAFAF9",
  },
  colQty: { width: "11%" },
  colDesc: { width: "53%", paddingRight: 8 },
  colPrice: { width: "18%", textAlign: "right" },
  colTotal: { width: "18%", textAlign: "right" },
  cell: {
    fontSize: 10,
    color: INK,
  },
  cellMuted: {
    fontSize: 9,
    color: MUTED,
    marginTop: 2,
    lineHeight: 1.35,
  },
  cellBold: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: INK,
  },
  footerBlock: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  payment: {
    width: "48%",
    borderWidth: 1,
    borderColor: LINE,
    borderRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  paymentTitle: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: GREEN,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  paymentLine: {
    fontSize: 9,
    color: INK,
    marginBottom: 2,
    lineHeight: 1.4,
  },
  totals: {
    width: "46%",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  totalLabel: {
    fontSize: 10,
    color: MUTED,
  },
  totalValue: {
    fontSize: 10,
    color: INK,
    fontFamily: "Helvetica",
  },
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 2,
    borderTopColor: GREEN,
  },
  balanceLabel: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: GREEN,
  },
  balanceValue: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: GREEN,
  },
  thanks: {
    marginTop: 22,
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
  },
});

function lineName(line: InvoiceLineItem): string {
  return line.description.trim() || "Item";
}

function lineDatesLabel(line: InvoiceLineItem): string {
  if (line.dates.length === 0) return "";
  return [...line.dates].sort().map(formatLessonDate).join("  ·  ");
}

export function LessonInvoicePDF({ draft }: { draft: InvoiceDraft }) {
  const total = invoiceSubtotal(draft.lines);
  const gst = gstFromInclusive(total);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.topBar} />

        <View style={styles.header}>
          <View style={styles.brandBlock}>
            <Text style={styles.brandName}>{INVOICE_ISSUER.name}</Text>
            {INVOICE_ISSUER.addressLines.map((line) => (
              <Text key={line} style={styles.issuerLine}>
                {line}
              </Text>
            ))}
            <Text style={styles.issuerLine}>Phone {INVOICE_ISSUER.phone}</Text>
            <Text style={styles.issuerLine}>{INVOICE_ISSUER.email}</Text>
            <Text style={styles.issuerLine}>ABN {INVOICE_ISSUER.abn}</Text>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Tax Invoice</Text>
            <Text style={styles.invoiceNoLabel}>INVOICE NO.</Text>
            <Text style={styles.invoiceNo}>{draft.invoiceNumber}</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>BILL TO</Text>
            <Text style={styles.cardValue}>{draft.billTo}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>DATE</Text>
            <Text style={styles.cardValue}>{formatInvoiceDate(draft.invoiceDate)}</Text>
            {draft.orderNo ? <Text style={styles.cardSub}>Order {draft.orderNo}</Text> : null}
          </View>
          <View style={[styles.card, styles.cardLast]}>
            <Text style={styles.cardLabel}>TERMS</Text>
            <Text style={styles.cardValue}>
              {draft.termsDate ? formatInvoiceDate(draft.termsDate) : "—"}
            </Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.colQty]}>QTY</Text>
            <Text style={[styles.th, styles.colDesc]}>DESCRIPTION</Text>
            <Text style={[styles.th, styles.colPrice]}>PRICE INC GST</Text>
            <Text style={[styles.th, styles.colTotal]}>TOTAL</Text>
          </View>

          {draft.lines.map((line, index) => {
            const dates = lineDatesLabel(line);
            return (
              <View
                key={line.id}
                style={index % 2 === 1 ? [styles.row, styles.rowAlt] : styles.row}
                wrap={false}
              >
                <Text style={[styles.cellBold, styles.colQty]}>{formatQuantity(line.quantity)}</Text>
                <View style={styles.colDesc}>
                  <Text style={styles.cellBold}>{lineName(line)}</Text>
                  {dates ? <Text style={styles.cellMuted}>{dates}</Text> : null}
                </View>
                <Text style={[styles.cell, styles.colPrice]}>{money(line.unitPrice)}</Text>
                <Text style={[styles.cellBold, styles.colTotal]}>{money(lineTotal(line))}</Text>
              </View>
            );
          })}
        </View>

        <View style={styles.footerBlock}>
          <View style={styles.payment}>
            <Text style={styles.paymentTitle}>PAYMENT DETAILS</Text>
            <Text style={styles.paymentLine}>EFT · {INVOICE_ISSUER.name}</Text>
            <Text style={styles.paymentLine}>BSB {INVOICE_ISSUER.bsb}</Text>
            <Text style={styles.paymentLine}>Account {INVOICE_ISSUER.accountNumber}</Text>
            <Text style={styles.paymentLine}>ABN {INVOICE_ISSUER.abn}</Text>
          </View>

          <View style={styles.totals}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total including GST</Text>
              <Text style={styles.totalValue}>{money(total)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>GST</Text>
              <Text style={styles.totalValue}>{money(gst)}</Text>
            </View>
            <View style={styles.balanceRow}>
              <Text style={styles.balanceLabel}>Balance due</Text>
              <Text style={styles.balanceValue}>{money(total)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.thanks}>Thank you · Blake Dowd Golf</Text>
      </Page>
    </Document>
  );
}
