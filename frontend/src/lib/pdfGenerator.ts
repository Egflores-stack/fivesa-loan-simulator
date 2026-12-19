import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type PdfSummaryItem = {
  label: string;
  value: string;
};

export type PdfTablePayload = {
  title: string;
  subtitle: string;
  companyName: string;
  generatedDate?: string;
  summaryItems: PdfSummaryItem[];
  columns: string[];
  rows: string[][];
};

export const createReportPdfDoc = ({
  title,
  subtitle,
  companyName,
  generatedDate,
  summaryItems,
  columns,
  rows,
}: PdfTablePayload): jsPDF => {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Encabezado Gris Pizarra Elegante
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 68, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(title, 36, 32);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`${companyName}  •  ${subtitle}`, 36, 50);

  if (generatedDate) {
    doc.text(`Generado: ${generatedDate}`, pageWidth - 36, 50, { align: "right" });
  }

  // Bloque de resumen
  let nextY = 88;
  if (summaryItems.length > 0) {
    const colCount = Math.min(4, summaryItems.length);
    const boxWidth = (pageWidth - 72 - (colCount - 1) * 10) / colCount;
    const boxHeight = 44;

    summaryItems.forEach((item, idx) => {
      const col = idx % colCount;
      const row = Math.floor(idx / colCount);
      const x = 36 + col * (boxWidth + 10);
      const y = nextY + row * (boxHeight + 8);

      doc.setFillColor(244, 247, 246);
      doc.setDrawColor(226, 232, 229);
      doc.roundedRect(x, y, boxWidth, boxHeight, 6, 6, "FD");

      doc.setTextColor(100, 116, 139);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.text(item.label, x + 10, y + 15);

      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(item.value, x + 10, y + 32);
    });

    const totalRows = Math.ceil(summaryItems.length / colCount);
    nextY += totalRows * (boxHeight + 8) + 12;
  }

  // Tabla de amortización / estado de cuenta
  autoTable(doc, {
    startY: nextY,
    head: [columns],
    body: rows,
    margin: { left: 36, right: 36, bottom: 36 },
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 229],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 249],
    },
  });

  return doc;
};

export const downloadReportPdf = (payload: PdfTablePayload, filename: string) => {
  const doc = createReportPdfDoc(payload);
  doc.save(filename);
};

export const createReportPdfFile = (payload: PdfTablePayload, filename: string): File => {
  const doc = createReportPdfDoc(payload);
  const blob = doc.output("blob");
  return new File([blob], filename, { type: "application/pdf" });
};
