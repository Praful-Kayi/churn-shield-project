# ChurnShield — Telecom Retention Decisioning Platform

An interactive telecom retention decisioning web application for churn prediction, uplift modeling, budget-constrained offer optimization, and A/B campaign experimentation — reported in **Indian Rupees (INR / ₹)**.

## The Problem It Solves

Telecom operators often waste retention budget discounting **Sure Things** (customers who would stay anyway) and **Lost Causes** (customers who will leave regardless). Standard churn prediction cannot separate *who is likely to churn* from *who will actually stay because of an offer*.

ChurnShield pairs churn risk scoring with causal uplift segmentation so campaign spend focuses on **Persuadable** subscribers while enforcing real-world budget, cost-per-customer, ROI floor, and channel constraints.

## Features

- **Retention Decisioning Overview**
  - Portfolio KPI strip: 12-month revenue at risk, expected saved revenue, portfolio net ROI, and wasted spend prevented.
  - Cumulative uplift (Qini) curve, churn precision-recall curve, uplift quadrant breakdown, latest A/B experiment snapshot, and regional revenue-at-risk chart across Indian metro circles.
  - **Live Budget Sensitivity** slider paired with direct inline INR editing.

- **Customers Panel & Advanced Filtering**
  - Slice the 1,200-subscriber panel by contract type, tenure range, churn risk score, uplift segment, internet service, city circle, and AutoPay status.
  - Sortable table, filtered CSV export, and a subscriber detail drawer with a **What-If Offer Simulator**.

- **Models & Uplift Analysis**
  - Compare **X-Learner** and **Two-Model (T-Learner)** uplift estimators side by side.
  - Precision-Recall (PR-AUC), ROC-AUC, calibration curve, interactive confusion matrix, and profit-optimal threshold solver.

- **Offer Optimizer & Editable Budget**
  - Directly edit the total campaign budget from the **top header bar**, the **Overview** sensitivity strip, or the **Offer Optimizer** control panel (supports plain rupees, commas, and shorthand like `4.5L` or `80k`, from `₹10,000` to `₹20 L`).
  - Adjust max cost per customer, minimum ROI floor, maximum recipient caps, and allocation policy (*Uplift-First*, *Value-Weighted*, or *Churn Score*).
  - Full **Offer CRUD**: add, edit, pause/resume, or delete retention offer types and tune their discount, fulfillment cost, uplift multiplier, and eligibility rules.
  - View the budget efficiency frontier, channel capacity mix, **Saved What-If Scenarios**, and export assignments as CSV.

- **A/B Campaigns & Reporting**
  - Create, manage, and evaluate retention A/B experiments with two-proportion significance testing (z-test / p-value) and incremental revenue tracking.
  - Built-in **Sample Size & Statistical Power Calculator** with estimated INR budget.
  - Export individual campaign reports as **CSV** or **PDF** (using `INR` prefix), or export all campaigns together as CSV.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4
- **Charts & Icons:** Recharts, Lucide React
- **Reports:** jsPDF, jspdf-autotable
- **Testing:** Node.js built-in test runner (`node:test`) via `tsx`

## Project Structure

```text
.
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── components/
    │   ├── CampaignsPage.tsx
    │   ├── CustomersPage.tsx
    │   ├── InlineBudgetEditor.tsx
    │   ├── MetricStat.tsx
    │   ├── ModelsUpliftPage.tsx
    │   ├── OfferModal.tsx
    │   ├── OfferOptimizerPage.tsx
    │   ├── OverviewPage.tsx
    │   └── Sidebar.tsx
    ├── data/
    │   └── telcoDataset.ts
    ├── types/
    │   └── domain.ts
    └── utils/
        ├── abTesting.ts
        ├── analytics.test.ts
        ├── currency.ts
        ├── exportReports.ts
        ├── filtering.ts
        ├── mlEngine.ts
        ├── optimizer.ts
        └── storage.ts
```

## Getting Started

### Prerequisites

- Node.js 20+ and npm

### Install & Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server on port `3000` |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts |

### Run Unit Tests

```bash
npx tsx --test src/utils/analytics.test.ts
```

Tests cover INR formatting and budget parsing (`parseBudgetINR`), deterministic dataset generation, advanced customer filtering, model evaluation metrics, budget-constrained offer optimization, A/B significance & sample size calculations, and CSV exporters.

## Data & Persistence

- Uses a **deterministic synthetic 1,200-subscriber dataset** modeled on the IBM Telco Customer Churn schema, localized with Indian telecom circles and INR pricing.
- Custom offers, budget constraints, campaigns, and saved what-if scenarios persist locally in the browser via `localStorage`.
- All analytics, optimization, and CSV/PDF exports run client-side — no external API keys or backend services are required.

## Pushing to Git

```bash
git init
git add .
git commit -m "Initial commit: ChurnShield retention decisioning platform"
git branch -M main
git remote add origin <your-repository-url>
git push -u origin main
```

## License

No license file is included yet. Add a license (e.g., MIT or Apache-2.0) before distributing publicly.
