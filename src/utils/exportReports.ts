import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  ABCampaign,
  CustomerRecord,
  OfferAssignment,
  UpliftModelType,
} from '../types/domain';
import { formatINR, formatINRPdf } from './currency';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCampaignCsvContent(campaign: ABCampaign): string {
  const rows: (string | number)[][] = [
    ['ChurnShield A/B Campaign Experiment Report'],
    ['Generated On', new Date().toISOString().slice(0, 19).replace('T', ' ')],
    ['Currency', 'INR (Indian Rupee)'],
    [],
    ['Campaign Metadata', 'Value'],
    ['Campaign ID', campaign.id],
    ['Campaign Name', campaign.name],
    ['Status', campaign.status],
    ['Start Date', campaign.startDate],
    ['Duration (Weeks)', campaign.durationWeeks],
    ['Targeting Strategy', campaign.strategyLabel],
    ['Uplift Model', campaign.upliftModel === 'x-learner' ? 'X-Learner' : 'Two-Model (T-Learner)'],
    ['Target Segment', campaign.targetSegmentSummary],
    ['Budget Allocated (INR)', campaign.budgetAllocatedINR],
    ['Treatment Split (%)', campaign.treatmentSplitPercent],
    ['Hypothesis', campaign.hypothesis],
    [],
    ['Incremental Revenue & Statistical Impact', 'Metric'],
    ['Absolute Retention Lift (pp)', `${campaign.absoluteLiftPp >= 0 ? '+' : ''}${campaign.absoluteLiftPp}`],
    ['Relative Lift (%)', `${campaign.relativeLiftPercent >= 0 ? '+' : ''}${campaign.relativeLiftPercent}%`],
    ['Incremental Retained Customers', campaign.incrementalRetainedCustomers],
    ['Incremental 12-Month Revenue (INR)', campaign.incrementalRevenueINR],
    ['Incremental 12-Month Revenue (Formatted)', formatINR(campaign.incrementalRevenueINR, true)],
    ['Campaign Offer Spend (INR)', campaign.treatment.totalSpendINR],
    ['Net Incremental Profit (INR)', campaign.netIncrementalProfitINR],
    ['Campaign ROI (%)', `${campaign.campaignRoiPercent}%`],
    ['Z-Score', campaign.zScore],
    ['P-Value', campaign.pValue],
    ['95% Confidence Interval (pp)', `[${campaign.confidenceIntervalPp[0]}, ${campaign.confidenceIntervalPp[1]}]`],
    ['Statistically Significant (alpha=0.05)', campaign.isStatisticallySignificant ? 'Yes' : 'No'],
    [],
    ['Variant Comparison', 'Group Size', 'Retained Count', 'Retention Rate (%)', 'Churn Rate (%)', 'Total Spend (INR)', 'Avg Offer Cost (INR)', 'Gross Revenue Scaled (INR)'],
    [
      campaign.treatment.name,
      campaign.treatment.size,
      campaign.treatment.retainedCount,
      campaign.treatment.retentionRate,
      campaign.treatment.churnRate,
      campaign.treatment.totalSpendINR,
      campaign.treatment.avgOfferCostINR,
      campaign.treatment.grossRevenueINR,
    ],
    [
      campaign.control.name,
      campaign.control.size,
      campaign.control.retainedCount,
      campaign.control.retentionRate,
      campaign.control.churnRate,
      campaign.control.totalSpendINR,
      campaign.control.avgOfferCostINR,
      campaign.control.grossRevenueINR,
    ],
    [],
    ['Offer Mix Breakdown', 'Recipients', 'Total Spend (INR)', 'Estimated Incremental Revenue (INR)'],
    ...campaign.offerMix.map((o) => [o.offerName, o.recipients, o.spendINR, o.incrementalINR]),
    [],
    ['Cumulative Revenue Trajectory', 'Treatment Cumulative (INR)', 'Control Cumulative (INR)', 'Incremental Revenue (INR)'],
    ...campaign.timeline.map((t) => [t.week, t.treatmentCumulativeINR, t.controlCumulativeINR, t.incrementalINR]),
  ];

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'campaign';
}

export function exportCampaignToCSV(campaign: ABCampaign): string {
  const csv = buildCampaignCsvContent(campaign);
  const filename = `churnshield-${sanitizeFilename(campaign.name)}-ab-report.csv`;
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, filename);
  return filename;
}

export function exportCampaignToPDF(campaign: ABCampaign): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Header band
  doc.setFillColor(15, 92, 92);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ChurnShield', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('A/B Retention Campaign & Incremental Revenue Report (INR)', margin, 52);

  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`,
    pageWidth - margin,
    34,
    { align: 'right' },
  );
  doc.text(`ID: ${campaign.id}`, pageWidth - margin, 52, { align: 'right' });

  // Title block
  let y = 102;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(campaign.name, margin, y);

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Status: ${campaign.status}  |  Strategy: ${campaign.strategyLabel}  |  Duration: ${campaign.durationWeeks} weeks  |  Start: ${campaign.startDate}`,
    margin,
    y,
  );

  y += 18;
  const hypLines = doc.splitTextToSize(`Hypothesis: ${campaign.hypothesis}`, pageWidth - margin * 2);
  doc.setTextColor(51, 65, 85);
  doc.text(hypLines, margin, y);
  y += hypLines.length * 12 + 12;

  // KPI Summary table (2x2 clean grid style)
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: {
      fillColor: [241, 243, 246],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 10,
      textColor: [15, 23, 42],
      cellPadding: 8,
    },
    head: [['Incremental Revenue (12m)', 'Net Incremental Profit', 'Campaign ROI', 'Retention Lift']],
    body: [
      [
        formatINRPdf(campaign.incrementalRevenueINR, true),
        formatINRPdf(campaign.netIncrementalProfitINR, true),
        `${campaign.campaignRoiPercent >= 0 ? '+' : ''}${campaign.campaignRoiPercent}%`,
        `${campaign.absoluteLiftPp >= 0 ? '+' : ''}${campaign.absoluteLiftPp} pp (${campaign.relativeLiftPercent >= 0 ? '+' : ''}${campaign.relativeLiftPercent}%)`,
      ],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Variant comparison
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Variant Comparison (Treatment vs Control)', margin, y);

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: {
      fillColor: [15, 92, 92],
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
    head: [['Variant', 'Size', 'Retained', 'Retention %', 'Churn %', 'Total Spend', 'Scaled Gross Rev.']],
    body: [
      [
        campaign.treatment.name,
        String(campaign.treatment.size),
        String(campaign.treatment.retainedCount),
        `${campaign.treatment.retentionRate}%`,
        `${campaign.treatment.churnRate}%`,
        formatINRPdf(campaign.treatment.totalSpendINR),
        formatINRPdf(campaign.treatment.grossRevenueINR),
      ],
      [
        campaign.control.name,
        String(campaign.control.size),
        String(campaign.control.retainedCount),
        `${campaign.control.retentionRate}%`,
        `${campaign.control.churnRate}%`,
        formatINRPdf(campaign.control.totalSpendINR),
        formatINRPdf(campaign.control.grossRevenueINR),
      ],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Statistical significance box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Statistical Significance Test', margin, y);

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [241, 243, 246], textColor: [15, 23, 42], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    head: [['Z-Score', 'Two-Sided P-Value', '95% Confidence Interval', 'Incremental Retained', 'Result (alpha = 0.05)']],
    body: [
      [
        String(campaign.zScore),
        String(campaign.pValue),
        `[${campaign.confidenceIntervalPp[0]} pp, ${campaign.confidenceIntervalPp[1]} pp]`,
        `${campaign.incrementalRetainedCustomers} subscribers`,
        campaign.isStatisticallySignificant ? 'Statistically Significant' : 'Inconclusive',
      ],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Offer mix table
  if (campaign.offerMix.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Offer Mix & Incremental Contribution', margin, y);

    autoTable(doc, {
      startY: y + 8,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      head: [['Retention Offer', 'Recipients', 'Total Spend', 'Incremental Revenue']],
      body: campaign.offerMix.map((o) => [
        o.offerName,
        String(o.recipients),
        formatINRPdf(o.spendINR),
        formatINRPdf(o.incrementalINR, true),
      ]),
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  }

  // Weekly trajectory table
  if (y < 640) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Cumulative Revenue Trajectory (INR)', margin, y);
    autoTable(doc, {
      startY: y + 8,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [241, 243, 246], textColor: [15, 23, 42], fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: [51, 65, 85] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      head: [['Week', 'Treatment Cumulative', 'Control Cumulative', 'Incremental Revenue']],
      body: campaign.timeline.map((t) => [
        t.week,
        formatINRPdf(t.treatmentCumulativeINR),
        formatINRPdf(t.controlCumulativeINR),
        formatINRPdf(t.incrementalINR, true),
      ]),
    });
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'ChurnShield Retention Decisioning Platform · All monetary figures reported in Indian Rupees (INR).',
    margin,
    pageHeight - 24,
  );

  const filename = `churnshield-${sanitizeFilename(campaign.name)}-ab-report.pdf`;
  doc.save(filename);
  return filename;
}

export function buildFilteredCustomersCsvContent(
  customers: CustomerRecord[],
  upliftModel: UpliftModelType,
  assignmentByCustomerId: Map<string, OfferAssignment>,
): string {
  const header = [
    'Subscriber ID',
    'Name',
    'City',
    'Contract',
    'Internet Service',
    'Tenure (Months)',
    'Monthly Charges (INR)',
    'Total Charges (INR)',
    '12m Expected Value (INR)',
    'AutoPay',
    'Support Tickets (6m)',
    'Churn Probability (%)',
    'Uplift Estimator',
    'Uplift Score (pp)',
    'Segment',
    'Assigned Offer',
    'Offer Cost (INR)',
  ];
  const rows: (string | number | boolean)[][] = [header];
  for (const c of customers) {
    const uplift = upliftModel === 'x-learner' ? c.xLearnerUplift : c.twoModelUplift;
    const segment = upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel;
    const assign = assignmentByCustomerId.get(c.id);
    rows.push([
      c.id,
      c.name,
      c.city,
      c.contract,
      c.internetService,
      c.tenureMonths,
      c.monthlyChargesINR,
      c.totalChargesINR,
      c.expectedLtvINR,
      c.autoPay ? 'Yes' : 'No',
      c.supportTickets6m,
      Number((c.churnProb * 100).toFixed(1)),
      upliftModel === 'x-learner' ? 'X-Learner' : 'Two-Model',
      Number((uplift * 100).toFixed(1)),
      segment,
      assign ? assign.offerName : 'Hold / None',
      assign ? assign.totalOutlayINR : 0,
    ]);
  }
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportFilteredCustomersCSV(
  customers: CustomerRecord[],
  upliftModel: UpliftModelType,
  assignmentByCustomerId: Map<string, OfferAssignment>,
): string {
  const csv = buildFilteredCustomersCsvContent(customers, upliftModel, assignmentByCustomerId);
  const filename = `churnshield-customers-slice-${customers.length}.csv`;
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, filename);
  return filename;
}

export function buildAssignmentsCsvContent(assignments: OfferAssignment[]): string {
  const header = [
    'Subscriber ID',
    'Name',
    'City',
    'Contract',
    'Segment',
    'Churn Risk (%)',
    'Uplift (pp)',
    'Assigned Offer',
    'Channel',
    'Discount Value (INR)',
    'Fulfillment Cost (INR)',
    'Total Outlay (INR)',
    'Expected Saved Revenue (INR)',
    'Expected Net Value (INR)',
    'Expected ROI (%)',
  ];
  const rows: (string | number)[][] = [header];
  for (const a of assignments) {
    rows.push([
      a.customerId,
      a.customerName,
      a.city,
      a.contract,
      a.segment,
      Number((a.churnProb * 100).toFixed(1)),
      Number((a.upliftScore * 100).toFixed(1)),
      a.offerName,
      a.offerChannel,
      a.discountValueINR,
      a.offerCostINR,
      a.totalOutlayINR,
      Math.round(a.expectedSavedRevenueINR),
      Math.round(a.expectedNetValueINR),
      Number(a.expectedRoiPercent.toFixed(1)),
    ]);
  }
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportAssignmentsCSV(assignments: OfferAssignment[]): string {
  const csv = buildAssignmentsCsvContent(assignments);
  const filename = `churnshield-offer-assignments-${assignments.length}.csv`;
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, filename);
  return filename;
}

export function buildAllCampaignsCsvContent(campaigns: ABCampaign[]): string {
  const header = [
    'Campaign ID',
    'Name',
    'Status',
    'Start Date',
    'Duration (Weeks)',
    'Strategy',
    'Budget Allocated (INR)',
    'Treatment Size',
    'Control Size',
    'Treatment Retention (%)',
    'Control Retention (%)',
    'Absolute Lift (pp)',
    'Offer Spend (INR)',
    'Incremental Revenue (INR)',
    'Net Incremental Profit (INR)',
    'Campaign ROI (%)',
    'Z-Score',
    'P-Value',
    'Significant (0.05)',
  ];
  const rows: (string | number)[][] = [header];
  for (const c of campaigns) {
    rows.push([
      c.id,
      c.name,
      c.status,
      c.startDate,
      c.durationWeeks,
      c.strategyLabel,
      c.budgetAllocatedINR,
      c.treatment.size,
      c.control.size,
      c.treatment.retentionRate,
      c.control.retentionRate,
      c.absoluteLiftPp,
      c.treatment.totalSpendINR,
      c.incrementalRevenueINR,
      c.netIncrementalProfitINR,
      c.campaignRoiPercent,
      c.zScore,
      c.pValue,
      c.isStatisticallySignificant ? 'Yes' : 'No',
    ]);
  }
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportAllCampaignsCSV(campaigns: ABCampaign[]): string {
  const csv = buildAllCampaignsCsvContent(campaigns);
  const filename = `churnshield-all-campaigns-summary.csv`;
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, filename);
  return filename;
}

