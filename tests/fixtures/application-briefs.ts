// Synthetic regression cases from the 1.3.0 baseline, never a holdout set.
export const cases = [
  [
    "Build a support inbox where agents triage urgent tickets and reply on mobile",
    "support inbox",
    "inbox",
    ["inbox-triage"],
  ],
  [
    "Design a payments dashboard for finance teams to reconcile failed payouts",
    "payments dashboard",
    "dashboard",
    [
      "finance-home-pinned-rail",
      "patternfly-dashboard",
      "carbon-dashboards",
      "kpi-strip-chart-rail",
      "kpi-tabs-chart",
    ],
  ],
  [
    "Create a team settings screen for admins to manage usage and billing",
    "team settings",
    "settings",
    ["settings-with-usage", "settings-two-column"],
  ],
  [
    "Build a developer console for monitoring deployment health and investigating failures",
    "deployment health",
    "deploy",
    ["deploy-health-lead"],
  ],
  [
    "Design an analytics dashboard to compare weekly revenue and conversion trends",
    "analytics dashboard",
    "dashboard",
    [
      "kpi-strip-chart-rail",
      "kpi-tabs-chart",
      "chart-pairs",
      "carbon-dashboards",
      "patternfly-dashboard",
    ],
  ],
  [
    "Create an inventory table with filters and bulk selection for warehouse staff",
    "inventory table",
    "bulk selection",
    ["patternfly-bulk-selection", "table-filter-bar", "patternfly-filters", "carbon-data-table"],
  ],
  [
    "Build a mobile wallet that shows balances and recent transactions",
    "mobile wallet",
    "wallet",
    ["wallet-balance-actions-assets", "ethereum-transactions"],
  ],
  [
    "Design a checkout form for entering card details and fixing errors",
    "card payment form",
    "payment card details",
    ["govuk-payment-card-details", "govuk-error-summary", "govuk-validation"],
  ],
  [
    "Create a patient portal where patients check their answers before submitting a form",
    "patient form",
    "check answers",
    ["nhs-check-answers", "govuk-check-answers", "nhs-question-pages"],
  ],
  [
    "Build an onboarding flow that helps a new teammate learn the product",
    "product onboarding",
    "onboarding",
    ["primer-feature-onboarding", "pie-onboarding-and-guided-tour"],
  ],
  [
    "Design a visual workflow builder with a canvas and an inspector panel",
    "workflow builder",
    "canvas",
    ["builder-canvas"],
  ],
  [
    "Create an order detail screen for store staff reviewing fulfillment status",
    "order detail",
    "detail",
    [
      "object-detail-header-grid",
      "tabbed-object-detail",
      "ant-detail-page",
      "patternfly-primary-detail",
    ],
  ],
] as const;
