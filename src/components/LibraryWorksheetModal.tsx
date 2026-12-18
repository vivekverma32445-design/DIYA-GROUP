import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import {
  addMonthsToDateDisplay,
  formatDisplayDate,
  formatIstTime,
  formatSeatCode,
  getSeatSection,
} from '../lib/api';
import { useBackStep } from '../lib/backNavigation';
import type { LibrarySettings, PaymentRecord, PublicUser, Shift } from '../types';
import { CustomSelect } from './CustomSelect';
import { downloadBulkReceiptsPdf } from './ReceiptModal';

interface LibraryWorksheetModalProps {
  isOpen: boolean;
  initialPeriod?: string;
  payments: PaymentRecord[];
  students: PublicUser[];
  shifts: Shift[];
  settings: LibrarySettings;
  onClose: () => void;
  onNotify?: (type: 'ok' | 'err', text: string) => void;
}

function getIstMonthKey(iso?: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(dt);
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function sanitizeFileSlug(val: string): string {
  return (
    val
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Worksheet'
  );
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface WorksheetRow {
  index: number;
  payment: PaymentRecord;
  dateLabel: string;
  timeLabel: string;
  receiptNo: string;
  studentName: string;
  fatherName: string;
  mobile: string;
  gender: string;
  address: string;
  seatLabel: string;
  shiftName: string;
  shiftTiming: string;
  planLabel: string;
  validityLabel: string;
  amount: number;
  method: string;
  utr: string;
  purpose: string;
  status: string;
}

export const LibraryWorksheetModal: React.FC<LibraryWorksheetModalProps> = ({
  isOpen,
  initialPeriod,
  payments,
  students,
  shifts,
  settings,
  onClose,
  onNotify,
}) => {
  useBackStep(isOpen, onClose, 44, 'library-worksheet-modal');

  const currentMonthKey = useMemo(() => getIstMonthKey(), []);

  const last3MonthKeys = useMemo(() => {
    const [curY, curM] = currentMonthKey.split('-').map(Number);
    const keys: string[] = [];
    if (curY && curM) {
      for (let i = 0; i < 3; i++) {
        const total = curY * 12 + (curM - 1) - i;
        const y = Math.floor(total / 12);
        const m = (total % 12) + 1;
        keys.push(`${y}-${String(m).padStart(2, '0')}`);
      }
    }
    return keys;
  }, [currentMonthKey]);

  const [period, setPeriod] = useState<string>(initialPeriod || currentMonthKey || 'ALL');
  const [shiftFilter, setShiftFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | 'CASH' | 'UPI'>('ALL');
  const [busyExport, setBusyExport] = useState<'pdf' | 'csv' | 'receipts' | null>(null);
  const [receiptsProgress, setReceiptsProgress] = useState<{ done: number; total: number } | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setPeriod(initialPeriod && initialPeriod !== 'ALL' ? initialPeriod : currentMonthKey || 'ALL');
    }
  }, [isOpen, initialPeriod, currentMonthKey]);

  const studentById = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const shiftById = useMemo(() => {
    const map = new Map<string, Shift>();
    for (const sh of shifts) map.set(sh.id, sh);
    return map;
  }, [shifts]);

  const monthOptions = useMemo(() => {
    const [curY, curM] = currentMonthKey.split('-').map(Number);
    const prevY = curM === 1 ? curY - 1 : curY;
    const prevM = curM === 1 ? 12 : curM - 1;
    const prevKey = `${prevY}-${String(prevM).padStart(2, '0')}`;

    const countByMonth = new Map<string, { count: number; total: number }>();

    // Ensure past 12 months are always selectable (including 3+ months back)
    if (curY && curM) {
      for (let i = 0; i < 12; i++) {
        const total = curY * 12 + (curM - 1) - i;
        const y = Math.floor(total / 12);
        const m = (total % 12) + 1;
        const key = `${y}-${String(m).padStart(2, '0')}`;
        countByMonth.set(key, { count: 0, total: 0 });
      }
    }

    let last3Count = 0;
    let last3Total = 0;
    let allTotal = 0;

    for (const p of payments) {
      const k = getIstMonthKey(p.confirmedAt || p.createdAt) || currentMonthKey;
      const cur = countByMonth.get(k) || { count: 0, total: 0 };
      cur.count += 1;
      if (p.status === 'CONFIRMED') {
        cur.total += p.amount;
        allTotal += p.amount;
      }
      countByMonth.set(k, cur);

      if (last3MonthKeys.includes(k)) {
        last3Count += 1;
        if (p.status === 'CONFIRMED') last3Total += p.amount;
      }
    }

    const sortedKeys = Array.from(countByMonth.keys()).sort((a, b) => b.localeCompare(a));

    return [
      {
        value: 'LAST_3',
        label: 'Last 3 Months (Combined Worksheet)',
        sublabel: `₹${last3Total.toLocaleString('en-IN')} · ${last3Count} record${last3Count === 1 ? '' : 's'}`,
        badge: `${last3Count}`,
      },
      {
        value: 'ALL',
        label: 'All Available Months (Complete Record)',
        sublabel: `₹${allTotal.toLocaleString('en-IN')} · ${payments.length} record${payments.length === 1 ? '' : 's'}`,
        badge: `${payments.length}`,
      },
      ...sortedKeys.map((k) => {
        const info = countByMonth.get(k) || { count: 0, total: 0 };
        const base = formatMonthLabel(k);
        const label =
          k === currentMonthKey
            ? `${base} (Current Month)`
            : k === prevKey
            ? `${base} (Previous Month)`
            : base;
        return {
          value: k,
          label,
          sublabel:
            info.count > 0
              ? `₹${info.total.toLocaleString('en-IN')} · ${info.count} record${info.count === 1 ? '' : 's'}`
              : '₹0 · No records in this month',
          badge: info.count > 0 ? `₹${info.total.toLocaleString('en-IN')}` : undefined,
        };
      }),
    ];
  }, [payments, currentMonthKey, last3MonthKeys]);

  const periodTitle = useMemo(() => {
    if (period === 'ALL') return 'All Available Months';
    if (period === 'LAST_3') {
      const oldest = last3MonthKeys[last3MonthKeys.length - 1];
      const newest = last3MonthKeys[0];
      if (oldest && newest) {
        return `Last 3 Months (${formatMonthLabel(oldest)} – ${formatMonthLabel(newest)})`;
      }
      return 'Last 3 Months';
    }
    return formatMonthLabel(period);
  }, [period, last3MonthKeys]);

  const rows: WorksheetRow[] = useMemo(() => {
    const matching = payments
      .filter((p) => {
        const key = getIstMonthKey(p.confirmedAt || p.createdAt);
        if (period === 'LAST_3') {
          if (!last3MonthKeys.includes(key)) return false;
        } else if (period !== 'ALL') {
          if (key !== period) return false;
        }
        if (shiftFilter !== 'ALL' && p.shiftId !== shiftFilter) return false;
        if (methodFilter !== 'ALL' && p.method !== methodFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.confirmedAt || a.createdAt).getTime() || 0;
        const tb = new Date(b.confirmedAt || b.createdAt).getTime() || 0;
        return ta - tb;
      });

    return matching.map((p, idx) => {
      const st = studentById.get(p.studentId);
      const sh = shiftById.get(p.shiftId);
      const refIso = p.confirmedAt || p.createdAt;
      const startBase = p.validFrom || refIso;
      const validFrom = formatDisplayDate(startBase);
      const validTo = p.validTo
        ? formatDisplayDate(p.validTo)
        : addMonthsToDateDisplay(startBase, p.planDuration);

      return {
        index: idx + 1,
        payment: p,
        dateLabel: formatDisplayDate(refIso),
        timeLabel: formatIstTime(refIso),
        receiptNo: p.receiptNo,
        studentName: p.studentName,
        fatherName: p.fatherName || st?.fatherName || '—',
        mobile: p.mobile || st?.mobile || '—',
        gender: st?.gender || getSeatSection(p.seatNumber),
        address: p.studentAddress || st?.address || '—',
        seatLabel: `${formatSeatCode(p.seatNumber)} (${getSeatSection(p.seatNumber)})`,
        shiftName: sh?.name || p.shiftName,
        shiftTiming: sh ? `${sh.startTime} – ${sh.endTime}` : 'As per schedule',
        planLabel: `${p.planDuration} Month${p.planDuration > 1 ? 's' : ''}`,
        validityLabel: `${validFrom} to ${validTo}`,
        amount: p.amount,
        method: p.method,
        utr:
          p.method === 'UPI' && p.utr && !['QR-UPI-VERIFIED', 'DESK-UPI'].includes(p.utr)
            ? p.utr
            : '—',
        purpose: p.purpose,
        status: p.status,
      };
    });
  }, [payments, period, last3MonthKeys, shiftFilter, methodFilter, studentById, shiftById]);

  const summary = useMemo(() => {
    let confirmedTotal = 0;
    let cashTotal = 0;
    let upiTotal = 0;
    let confirmedCount = 0;
    const uniqueStudentIds = new Set<string>();

    for (const r of rows) {
      uniqueStudentIds.add(r.payment.studentId || r.mobile);
      if (r.status === 'CONFIRMED') {
        confirmedTotal += r.amount;
        confirmedCount += 1;
        if (r.method === 'CASH') cashTotal += r.amount;
        else if (r.method === 'UPI') upiTotal += r.amount;
      }
    }

    return {
      totalRows: rows.length,
      confirmedCount,
      uniqueStudents: uniqueStudentIds.size,
      confirmedTotal,
      cashTotal,
      upiTotal,
    };
  }, [rows]);

  const baseFileName = useMemo(() => {
    const periodSlug =
      period === 'ALL'
        ? 'All_Months'
        : period === 'LAST_3'
        ? 'Last_3_Months'
        : sanitizeFileSlug(formatMonthLabel(period));
    const shiftObj = shifts.find((s) => s.id === shiftFilter);
    const shiftSlug = shiftObj ? `_${sanitizeFileSlug(shiftObj.name)}` : '';
    const modeSlug = methodFilter !== 'ALL' ? `_${methodFilter}` : '';
    return `Diya_Library_Worksheet_${periodSlug}${shiftSlug}${modeSlug}`;
  }, [period, shiftFilter, methodFilter, shifts]);

  const handleDownloadPdf = async () => {
    if (rows.length === 0 || busyExport) return;
    setBusyExport('pdf');
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const generatedStr = `${formatDisplayDate(new Date().toISOString())}, ${formatIstTime(new Date().toISOString())}`;

      doc.setProperties({
        title: `${settings.libraryName} — ${periodTitle} Worksheet`,
        subject: `Monthly Library Revenue & Student Allotment Worksheet (${periodTitle})`,
        author: settings.libraryName,
      });

      // Top Brand Header Banner
      doc.setFillColor(11, 79, 40);
      doc.rect(0, 0, pageW, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(`${settings.libraryName} — Monthly Record Worksheet`, 12, 10.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `${settings.address}  |  Contact: ${settings.primaryMobile}  |  Generated: ${generatedStr}`,
        12,
        16.5
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`Period: ${periodTitle}`, pageW - 12, 11, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Records: ${summary.totalRows}  |  Students: ${summary.uniqueStudents}`,
        pageW - 12,
        16.5,
        { align: 'right' }
      );

      // Summary Strip Box
      doc.setFillColor(234, 247, 239);
      doc.setDrawColor(199, 228, 209);
      doc.roundedRect(12, 27, pageW - 24, 12, 2, 2, 'FD');
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(
        `Confirmed Collection: Rs. ${summary.confirmedTotal.toLocaleString('en-IN')}/-`,
        16,
        34.3
      );
      doc.text(`Cash: Rs. ${summary.cashTotal.toLocaleString('en-IN')}/-`, 98, 34.3);
      doc.text(`UPI: Rs. ${summary.upiTotal.toLocaleString('en-IN')}/-`, 156, 34.3);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Shift: ${shiftFilter === 'ALL' ? 'All Shifts' : shiftById.get(shiftFilter)?.name || shiftFilter}  |  Mode: ${methodFilter}`,
        pageW - 16,
        34.3,
        { align: 'right' }
      );

      // Detailed Worksheet Table
      autoTable(doc, {
        startY: 42,
        margin: { left: 10, right: 10, bottom: 14 },
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          cellPadding: 2.2,
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          valign: 'middle',
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [11, 79, 40],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        head: [
          [
            '#',
            'Date & Time',
            'Receipt No',
            'Student & Guardian',
            'Mobile & Address',
            'Seat',
            'Shift & Timing',
            'Validity & Plan',
            'Amount',
            'Mode / UTR',
            'Type & Status',
          ],
        ],
        body: rows.map((r) => [
          String(r.index),
          `${r.dateLabel}\n${r.timeLabel}`,
          r.receiptNo,
          `${r.studentName}\nS/D/o: ${r.fatherName}`,
          `${r.mobile}\n${r.address}`,
          r.seatLabel,
          `${r.shiftName}\n${r.shiftTiming}`,
          `${r.validityLabel}\n(${r.planLabel})`,
          `Rs. ${r.amount.toLocaleString('en-IN')}`,
          r.utr !== '—' ? `${r.method}\nUTR: ${r.utr}` : r.method,
          `${r.purpose}\n${r.status}`,
        ]),
        foot: [
          [
            '',
            'TOTAL',
            `${summary.totalRows} Records`,
            `${summary.uniqueStudents} Unique Students`,
            '',
            '',
            '',
            'Confirmed Total:',
            `Rs. ${summary.confirmedTotal.toLocaleString('en-IN')}`,
            `Cash Rs.${summary.cashTotal.toLocaleString('en-IN')}\nUPI Rs.${summary.upiTotal.toLocaleString('en-IN')}`,
            `${summary.confirmedCount} Paid`,
          ],
        ],
        footStyles: {
          fillColor: [234, 247, 239],
          textColor: [11, 79, 40],
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 22 },
          2: { cellWidth: 23 },
          3: { cellWidth: 34 },
          4: { cellWidth: 35 },
          5: { cellWidth: 18 },
          6: { cellWidth: 33 },
          7: { cellWidth: 34 },
          8: { cellWidth: 19, halign: 'right', fontStyle: 'bold' },
          9: { cellWidth: 28 },
          10: { cellWidth: 23 },
        },
        didDrawPage: (hookData) => {
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text(
            `${settings.libraryName} — Official Monthly Archive Worksheet (${periodTitle})`,
            10,
            pageH - 6
          );
          doc.text(
            `Page ${hookData.pageNumber} of ${doc.getNumberOfPages()}`,
            pageW - 10,
            pageH - 6,
            { align: 'right' }
          );
        },
      });

      const fileName = `${baseFileName}.pdf`;
      const pdfBlob = doc.output('blob');
      triggerDownload(pdfBlob, fileName);
      onNotify?.('ok', `Worksheet PDF downloaded: ${fileName}`);
    } catch {
      onNotify?.('err', 'Could not generate Worksheet PDF. Please try again.');
    } finally {
      setBusyExport(null);
    }
  };

  const handleDownloadCsv = () => {
    if (rows.length === 0 || busyExport) return;
    setBusyExport('csv');
    try {
      const headers = [
        'Sr No',
        'Date',
        'Time (IST)',
        'Receipt No',
        'Student Name',
        'Father / Guardian Name',
        'Mobile',
        'Gender / Section',
        'Address',
        'Seat No',
        'Shift Name',
        'Shift Timing',
        'Plan Duration',
        'Membership Validity',
        'Amount (INR)',
        'Payment Method',
        'UTR / Ref',
        'Purpose',
        'Status',
      ];
      const csvLines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.index,
            r.dateLabel,
            r.timeLabel,
            r.receiptNo,
            r.studentName,
            r.fatherName,
            r.mobile,
            r.gender,
            r.address,
            r.seatLabel,
            r.shiftName,
            r.shiftTiming,
            r.planLabel,
            r.validityLabel,
            r.amount,
            r.method,
            r.utr,
            r.purpose,
            r.status,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
        '',
        [
          'SUMMARY',
          periodTitle,
          `Records: ${summary.totalRows}`,
          `Unique Students: ${summary.uniqueStudents}`,
          `Confirmed Total: INR ${summary.confirmedTotal}`,
          `Cash: INR ${summary.cashTotal}`,
          `UPI: INR ${summary.upiTotal}`,
        ]
          .map(escapeCsvCell)
          .join(','),
      ];

      // Prepend UTF-8 BOM so Excel / Google Sheets opens rupee symbols & Indian names cleanly
      const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const fileName = `${baseFileName}.csv`;
      triggerDownload(blob, fileName);
      onNotify?.('ok', `Excel/CSV Worksheet saved: ${fileName}`);
    } finally {
      setBusyExport(null);
    }
  };

  const handleDownloadAllReceiptsPdf = async () => {
    if (rows.length === 0 || busyExport !== null) return;
    setBusyExport('receipts');
    setReceiptsProgress({ done: 0, total: rows.length });
    try {
      const photoMap = new Map<string, string | null | undefined>();
      for (const s of students) photoMap.set(s.id, s.photoUrl);
      const savedName = await downloadBulkReceiptsPdf(
        rows.map((r) => r.payment),
        settings,
        shifts,
        photoMap,
        periodTitle,
        (done, total) => setReceiptsProgress({ done, total })
      );
      if (savedName) {
        onNotify?.('ok', `All ${rows.length} Official Receipts saved in one PDF: ${savedName}`);
      }
    } catch {
      onNotify?.('err', 'Could not generate bulk receipts PDF. Please try again.');
    } finally {
      setBusyExport(null);
      setReceiptsProgress(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:overflow-visible"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] print:max-h-none print:rounded-none print:border-0 print:shadow-none"
      >
        {/* Top Chrome Header (Hidden on Print) */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-start sm:items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="min-w-0">
            <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
              Library Monthly Worksheet &amp; Bulk Print
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select any previous month, current month, or last 3 months to download as PDF / Excel or print.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close worksheet modal"
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Controls & Export Action Buttons (Hidden on Print) */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shrink-0 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Select Month / Period
              </label>
              <CustomSelect
                value={period}
                onChange={setPeriod}
                title="Select Worksheet Period"
                searchable
                searchPlaceholder="Search month or year..."
                options={monthOptions}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Filter by Shift
              </label>
              <CustomSelect
                value={shiftFilter}
                onChange={setShiftFilter}
                title="Filter by Shift"
                options={[
                  { value: 'ALL', label: 'All Shifts' },
                  ...shifts.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: `${s.startTime} – ${s.endTime}`,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                Payment Mode
              </label>
              <CustomSelect
                value={methodFilter}
                onChange={(val) => setMethodFilter(val as 'ALL' | 'CASH' | 'UPI')}
                title="Payment Mode"
                options={[
                  { value: 'ALL', label: 'All Modes (Cash + UPI)' },
                  { value: 'CASH', label: 'Cash Only' },
                  { value: 'UPI', label: 'UPI Only' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={rows.length === 0 || busyExport !== null}
              onClick={() => void handleDownloadPdf()}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busyExport === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              {busyExport === 'pdf' ? 'Generating PDF...' : 'Download Worksheet (PDF)'}
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || busyExport !== null}
              onClick={() => void handleDownloadAllReceiptsPdf()}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {busyExport === 'receipts' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {busyExport === 'receipts' && receiptsProgress
                ? `Receipts PDF (${receiptsProgress.done}/${receiptsProgress.total})...`
                : `All Receipts PDF (${rows.length})`}
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || busyExport !== null}
              onClick={handleDownloadCsv}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Excel (CSV)
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>

        {/* Scrollable Printable Worksheet Sheet */}
        <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-5 bg-slate-100 dark:bg-slate-950 print:p-0 print:bg-white print:overflow-visible">
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:rounded-none print:border-0 print:shadow-none">
            {/* Printable Worksheet Header Banner */}
            <div className="bg-[#0B4F28] text-white px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-base sm:text-lg font-extrabold">
                  {settings.libraryName} — Monthly Record Worksheet
                </h4>
                <p className="text-[11px] sm:text-xs text-emerald-100 mt-0.5">
                  {settings.address} · {settings.primaryMobile}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs sm:text-sm font-bold flex items-center sm:justify-end gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {periodTitle}
                </p>
                <p className="text-[11px] text-emerald-100 mt-0.5">
                  Generated {formatDisplayDate(new Date().toISOString())}
                </p>
              </div>
            </div>

            {/* Summary KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-4 bg-[#F4FBF6] border-b border-[#D4EBD9]">
              <div className="rounded-xl bg-white border border-[#DCE8DF] p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Records</p>
                <p className="font-mono-num text-base font-extrabold text-slate-900 mt-0.5">
                  {summary.totalRows}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#DCE8DF] p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Unique Students</p>
                <p className="font-mono-num text-base font-extrabold text-slate-900 mt-0.5">
                  {summary.uniqueStudents}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#DCE8DF] p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Collection</p>
                <p className="font-mono-num text-base font-extrabold text-[#0B4F28] mt-0.5">
                  ₹{summary.confirmedTotal.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#DCE8DF] p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Cash</p>
                <p className="font-mono-num text-base font-extrabold text-slate-800 mt-0.5">
                  ₹{summary.cashTotal.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#DCE8DF] p-2.5 col-span-2 sm:col-span-1">
                <p className="text-[10px] font-bold uppercase text-slate-500">UPI</p>
                <p className="font-mono-num text-base font-extrabold text-[#0B4F28] mt-0.5">
                  ₹{summary.upiTotal.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Worksheet Table */}
            {rows.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FileSpreadsheet className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="font-bold text-sm text-slate-700">
                  No records found for {periodTitle}
                </p>
                <p className="text-xs text-slate-500">
                  Try choosing &quot;Last 3 Months&quot;, &quot;All Available Months&quot;, or another month with recorded payments.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 text-[11px] uppercase tracking-wide">
                      <th className="py-2.5 px-3 font-extrabold">#</th>
                      <th className="py-2.5 px-3 font-extrabold">Date &amp; Time</th>
                      <th className="py-2.5 px-3 font-extrabold">Receipt #</th>
                      <th className="py-2.5 px-3 font-extrabold">Student &amp; Guardian</th>
                      <th className="py-2.5 px-3 font-extrabold">Mobile &amp; Address</th>
                      <th className="py-2.5 px-3 font-extrabold">Seat</th>
                      <th className="py-2.5 px-3 font-extrabold">Shift &amp; Timing</th>
                      <th className="py-2.5 px-3 font-extrabold">Validity &amp; Plan</th>
                      <th className="py-2.5 px-3 font-extrabold text-right">Amount</th>
                      <th className="py-2.5 px-3 font-extrabold">Mode / UTR</th>
                      <th className="py-2.5 px-3 font-extrabold">Type / Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((r) => (
                      <tr key={r.payment.id} className="hover:bg-slate-50 align-top">
                        <td className="py-2.5 px-3 font-mono-num font-bold text-slate-500">
                          {r.index}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{r.dateLabel}</div>
                          <div className="text-[10px] text-slate-500">{r.timeLabel}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num font-bold whitespace-nowrap text-slate-800">
                          {r.receiptNo}
                        </td>
                        <td className="py-2.5 px-3 min-w-[140px]">
                          <div className="font-bold text-slate-900">{r.studentName}</div>
                          <div className="text-[11px] text-slate-500">S/D/o: {r.fatherName}</div>
                        </td>
                        <td className="py-2.5 px-3 min-w-[140px]">
                          <div className="font-mono-num font-semibold text-slate-800">{r.mobile}</div>
                          <div className="text-[11px] text-slate-500 line-clamp-2">{r.address}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num font-bold whitespace-nowrap text-slate-900">
                          {r.seatLabel}
                        </td>
                        <td className="py-2.5 px-3 min-w-[145px]">
                          <div className="font-semibold text-slate-900">{r.shiftName}</div>
                          <div className="text-[11px] font-mono-num text-slate-500">{r.shiftTiming}</div>
                        </td>
                        <td className="py-2.5 px-3 min-w-[155px]">
                          <div className="font-mono-num font-semibold text-slate-800">{r.validityLabel}</div>
                          <div className="text-[11px] text-slate-500">{r.planLabel}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num font-extrabold text-right whitespace-nowrap text-[#0B4F28]">
                          ₹{r.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-800">{r.method}</div>
                          {r.utr !== '—' && (
                            <div className="text-[10px] font-mono-num text-slate-500">UTR: {r.utr}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{r.purpose}</div>
                          <div className="text-[10px] font-bold text-[#0B4F28]">{r.status}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#EAF7EF] font-bold text-[#0B4F28] border-t-2 border-[#0B4F28]/30">
                      <td colSpan={8} className="py-3 px-3 text-right uppercase text-[11px] tracking-wide">
                        Total Confirmed Collection ({summary.confirmedCount} paid · {summary.uniqueStudents} students)
                      </td>
                      <td className="py-3 px-3 font-mono-num text-sm font-extrabold text-right whitespace-nowrap">
                        ₹{summary.confirmedTotal.toLocaleString('en-IN')}
                      </td>
                      <td colSpan={2} className="py-3 px-3 font-mono-num text-[11px] whitespace-nowrap">
                        Cash ₹{summary.cashTotal.toLocaleString('en-IN')} · UPI ₹{summary.upiTotal.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
