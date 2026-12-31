import { stemTerm, tokenize } from "./text.js";
// Original, first-party design decisions. References supply additional evidence.
// Qualification belongs to a tested build, never inferred from a lexical match.
export interface Workflow {
  task: string;
  cues: string[];
  signals: [string, string];
  domain: string;
  pattern: string;
  style: string;
  layout: string;
  recovery: string;
  verify: string;
  ios: string;
  android: string;
}

export const workflows: Workflow[] = [
  {
    task: "Support triage",
    signals: ["customer conversation email inbox ticket", "reply triage assign respond message"],
    cues: [
      "support inbox",
      "inbox",
      "support triage",
      "support tickets",
      "help desk",
      "customer support",
      "ticket queue",
      "agent replies",
    ],
    domain: "b2b-saas",
    pattern: "inbox-triage",
    style: "achromatic-ledger",
    layout:
      "On wide screens place a compact queue beside the active thread. Lead each row with sender and subject, then urgency in words and the last reply time. Collapse account history first so the composer stays in view.",
    recovery:
      "Keep drafts per ticket. After a send timeout show delivery status and reconcile before enabling resend. Surface concurrent assignment next to the reply.",
    verify:
      "Switch threads mid-draft, return and send once. Resolve the last item and verify focus moves to the queue heading.",
    ios: "Bind NavigationSplitView selection to ticket ID. Keep the composer above the keyboard with safeAreaInset and expose Assign outside swipe actions.",
    android:
      "Use ListDetailPaneScaffold. Save selected ID and list position, apply IME insets to the composer and let Back return to the same ticket.",
  },
  {
    task: "Payment reconciliation",
    signals: [
      "bank payout transaction deposit payment finance financial",
      "match unmatched disbursement reconcile reconciliation settle",
    ],
    cues: [
      "bank reconciliation",
      "reconcile payments",
      "settlement",
      "payouts",
      "payments dashboard",
      "unmatched payments",
      "ledger",
    ],
    domain: "fintech-payments",
    pattern: "finance-home-pinned-rail",
    style: "achromatic-ledger",
    layout:
      "Place unmatched amount and settlement date above an exception ledger. Align gross, fees and net by decimal, group by currency and show the selected bank line beside the candidate transfer.",
    recovery:
      "Hold ambiguous matches for review. If balances change, refresh both sides and show the delta before committing.",
    verify:
      "Match two partial payouts, undo one and compare totals against the source ledger for each currency.",
    ios: "Present a comparison sheet with labeled amounts and a detent that expands for large text. Keep confirmation separate from row selection.",
    android:
      "Use an adaptive supporting pane for the match comparison. Restore selected transfer IDs after recreation and announce the revised difference.",
  },
  {
    task: "Account and billing",
    signals: ["plan subscription seat account", "change upgrade downgrade paid administer manage"],
    cues: [
      "billing",
      "team settings",
      "account settings",
      "subscription",
      "usage limits",
      "change plan",
    ],
    domain: "b2b-saas",
    pattern: "settings-with-usage",
    style: "framed-sheet",
    layout:
      "Keep account scope above section navigation. Pair actual usage with its reset date and place plan cost, effective date and proration immediately before confirmation.",
    recovery:
      "Show read-only permissions with the owner to contact. Preserve unsaved edits and compare server changes after a conflict.",
    verify:
      "Test a downgrade above quota and a permission change while editing. Neither should silently discard data.",
    ios: "Group settings in Form sections with LabeledContent. Use a navigation destination for plan review and protect dismissal while saving.",
    android:
      "Use a settings list and nested destinations. Intercept Back only for dirty fields and preserve edits across rotation.",
  },
  {
    task: "Deployment health",
    signals: ["rollout release deploy service server", "failed failure monitor health status sre"],
    cues: [
      "deployment",
      "deployments",
      "deploy",
      "service health",
      "incident",
      "service monitoring",
      "build failures",
      "observability",
    ],
    domain: "developer-tools",
    pattern: "deploy-health-lead",
    style: "data-terminal",
    layout:
      "Lead with environment, live revision and last healthy time. Align the release timeline to error rate so regressions are traceable. Keep raw logs one disclosure away.",
    recovery:
      "Freeze the last good reading during disconnects and label its age. Require a target revision and affected services before rollback.",
    verify:
      "Pause streaming with a log line selected, reconnect and ensure the selection survives without jumping to the tail.",
    ios: "Use a selectable log detail with a pause toolbar action. Show the environment in the navigation title and expose incident status to VoiceOver.",
    android:
      "Use a keyed LazyColumn with explicit follow-tail state. Keep environment visible in the top bar and restore the selected revision on Back.",
  },
  {
    task: "Analytics comparison",
    signals: [
      "sale metric signup period cohort conversion",
      "trend compare week dashboard chart statistic",
    ],
    cues: [
      "analytics",
      "kpi",
      "conversion trends",
      "revenue",
      "compare metrics",
      "time series",
      "data visualization",
    ],
    domain: "data-analytics",
    pattern: "kpi-tabs-chart",
    style: "accent-ladder",
    layout:
      "Start with the question and active cohort. Align periods on a common axis, label both series directly and put the absolute change beside the percentage. Offer the underlying table.",
    recovery:
      "Distinguish a missing sample from zero. Mark partial periods and preserve filters when retrying a failed comparison.",
    verify:
      "Change the date range and check totals, chart, table, export and accessible summary agree.",
    ios: "Use Swift Charts with an accessible summary and point descriptions. Move date comparison into a sheet on compact widths.",
    android:
      "Use a scrollable filter row, a chart with a textual semantics summary and an equivalent list of samples reachable without gestures.",
  },
  {
    task: "Inventory operations",
    signals: ["stock sku item inventory", "filter select bulk reorder adjust quantity"],
    cues: [
      "inventory",
      "warehouse",
      "stock levels",
      "bulk selection",
      "bulk actions",
      "data table",
      "stock keeping",
    ],
    domain: "retail",
    pattern: "patternfly-bulk-selection",
    style: "achromatic-ledger",
    layout:
      "Keep search, active filters and result count above aligned SKU, location and quantity columns. Replace the toolbar with a scoped action bar on selection. Distinguish this page from all matches.",
    recovery:
      "Show succeeded and failed rows separately. Keep failed IDs selected for retry and revalidate stock before a second adjustment.",
    verify:
      "Select across pages, narrow the filter and check that the action describes exactly which hidden records are affected.",
    ios: "Use a Table on regular width and a List with EditMode on phones. Offer batch actions in a bottom toolbar with a selection count.",
    android:
      "Use keyed lazy rows, checkboxes and a contextual app bar. Back clears selection before leaving the filtered list.",
  },
  {
    task: "Wallet and transfer",
    signals: ["fund transfer recipient money", "send sending pay fee review confirm"],
    cues: [
      "wallet",
      "send money",
      "transfer funds",
      "crypto transfer",
      "recent transactions",
      "balances",
    ],
    domain: "fintech-payments",
    pattern: "wallet-balance-actions-assets",
    style: "true-black-flat",
    layout:
      "Separate spendable and pending funds. Group activity by posting date. A review step shows recipient, network, amount, fee and total debit in one reading order.",
    recovery:
      "When submission is uncertain, show the existing transfer reference and refresh status before permitting another attempt. Mask sensitive amounts on demand.",
    verify:
      "Change the fee during review and verify a fresh confirmation is required. Test a pending response without duplicating the transfer.",
    ios: "Use a navigation stack for review, privacySensitive for amounts and a labeled control to reveal the complete destination.",
    android:
      "Use a review destination with a scrollable amount breakdown. Keep only a transaction reference in saved state and reload status on resume.",
  },
  {
    task: "Checkout",
    signals: ["payment basket cart delivery", "address checkout collect basket purchase pay"],
    cues: [
      "checkout",
      "card details",
      "card payment",
      "payment form",
      "shopping cart",
      "place order",
    ],
    domain: "ecommerce-dtc",
    pattern: "govuk-payment-card-details",
    style: "framed-sheet",
    layout:
      "Keep fulfillment, payment and review in reading order. Put delivery charges, tax and total beside the final purchase action. Label optional fields explicitly.",
    recovery:
      "Link a concise error summary to fields. Preserve safe address inputs after declines and let the payment provider handle sensitive payment fields.",
    verify:
      "Exercise a declined payment, a changed delivery price and a double tap. Check the order is placed once with the reviewed total.",
    ios: "Use address content types and a review sheet with a visible total. Scroll to the first invalid field using FocusState.",
    android:
      "Pair IME Next with explicit field labels. Use a bottom action inset above system navigation and move accessibility focus to the error summary.",
  },
  {
    task: "Patient intake",
    signals: ["clinic health medical patient", "registration answer intake history form"],
    cues: [
      "patient",
      "intake",
      "check answers",
      "medical history",
      "health questionnaire",
      "patient portal",
    ],
    domain: "healthcare-wellness",
    pattern: "nhs-check-answers",
    style: "framed-sheet",
    layout:
      "Ask one related group of questions at a time. Explain why sensitive fields are needed. End with a read-back grouped by topic and specific edit links that return to review.",
    recovery:
      "Distinguish unknown, declined and unanswered. On timeout explain what was saved without exposing sensitive answers in notifications.",
    verify:
      "Edit an earlier answer that invalidates a later branch. Confirm obsolete answers are excluded and review focus returns to the edited group.",
    ios: "Use Form sections and a progress label rather than color. Secure sensitive drafts outside scene storage and protect app-switcher previews.",
    android:
      "Group questions with semantic headings. Keep answers out of saved instance state and restore the step from an authorized draft.",
  },
  {
    task: "Onboarding",
    signals: ["hire teammate employee user", "first guide walkthrough welcome new"],
    cues: [
      "onboarding",
      "first run",
      "welcome flow",
      "getting started",
      "new teammate",
      "product tour",
    ],
    domain: "productivity",
    pattern: "primer-feature-onboarding",
    style: "editorial-greeting",
    layout:
      "Lead with the first useful task. Put a small worked example next to the editable result. Ask for permissions only when their benefit becomes clear and keep Skip visible.",
    recovery:
      "Resume at the first unfinished task. Provide a manual path after a denied permission and let users remove sample data.",
    verify: "Skip setup, reopen from help and complete the task without repeating completed steps.",
    ios: "Use a navigation stack with explicit Skip and Back. Resume after a system permission sheet without presenting it twice.",
    android:
      "Use a single task destination per step. Re-evaluate permissions on resume and preserve completion through activity recreation.",
  },
  {
    task: "Workflow editing",
    signals: ["node flowchart edge pipeline", "connect drag move edit link"],
    cues: [
      "workflow builder",
      "node editor",
      "node canvas",
      "visual workflow",
      "automation builder",
      "inspector panel",
      "flow editor",
    ],
    domain: "developer-tools",
    pattern: "builder-canvas",
    style: "data-terminal",
    layout:
      "Keep an ordered outline synchronized with the graph. Show the selected node, inputs and downstream effects in an inspector. Provide explicit Connect and Move commands alongside drag.",
    recovery:
      "Highlight the exact invalid edge and keep valid configuration intact. Allow undo of a deletion with its connections and preserve draft versions.",
    verify:
      "Build and reorder a complete flow without dragging. Undo a node deletion and ensure both edges and inputs return.",
    ios: "Pair a zoomable canvas with a navigable node list. Offer Move Up and Connect as accessibility actions and inspector sheets.",
    android:
      "Use a supporting pane for properties and a modal bottom sheet on compact widths. Provide custom semantics actions for every drag operation.",
  },
  {
    task: "Order fulfillment",
    signals: ["purchase order shipment package", "shipping tracking delivery timeline fulfillment"],
    cues: [
      "order detail",
      "order management",
      "fulfillment",
      "fulfilment",
      "shipment",
      "order status",
      "track order",
    ],
    domain: "ecommerce-dtc",
    pattern: "object-detail-header-grid",
    style: "accent-ladder",
    layout:
      "Anchor the order number, current state and next permitted action. Group line items by shipment. Place totals and payment state above a timestamped event history.",
    recovery:
      "Distinguish partial shipment, canceled items and pending refunds. Refresh permissions and stock before applying an action to an outdated order.",
    verify:
      "Split a delivery, return one line and confirm the outstanding quantity and refund remain visible together.",
    ios: "Use grouped sections per package and a disclosure for tracking history. Present irreversible actions in a confirmation dialog with the order ID.",
    android:
      "Open detail from a keyed order list. Retain the expanded shipment through rotation and announce changed status without moving focus.",
  },
];

export const components = [
  [
    "dialog",
    "dialog modal confirmation destructive",
    "carbon-dialog-pattern",
    "Name the consequence in the title. Start focus on the safe choice, contain focus while open and restore it on dismissal.",
  ],
  [
    "form",
    "form input validation field",
    "carbon-forms-pattern",
    "Keep labels visible above fields. Associate help and errors. Focus the first invalid input without clearing valid values.",
  ],
  [
    "search",
    "search autocomplete typeahead combobox",
    "carbon-search-pattern",
    "Keep entered text visible, cancel obsolete queries and announce result counts. Escape dismisses suggestions before clearing.",
  ],
  [
    "navigation",
    "navigation tabs sidebar menu",
    "primer-navigation",
    "Keep current location and parent visible. Preserve scroll and selection on return. Give each destination a persistent label.",
  ],
  [
    "table",
    "table list grid filters",
    "carbon-data-table",
    "Align types by column. Expose sorting and selection in headers. Keep record identity visible when columns collapse.",
  ],
  [
    "feedback",
    "toast notification alert feedback",
    "carbon-notification",
    "Put corrective feedback by its cause. Announce once, persist actionable errors and offer retry without losing work.",
  ],
  [
    "button",
    "button action",
    "carbon-button",
    "Use an action verb and object. Reserve width while busy and prevent duplicate activation. Label icon-only actions.",
  ],
  [
    "chart",
    "chart graph visualization",
    "kpi-tabs-chart",
    "Label units and series directly. Provide a summary and equivalent table. Expose values without hover.",
  ],
  [
    "media",
    "media gallery video carousel",
    "carbon-button",
    "Reserve aspect ratio, provide captions or alternatives and expose named play, pause and next controls without autoplay.",
  ],
] as const;

export const websites = [
  [
    "editorial",
    "editorial magazine publishing news blog journal",
    "media-editorial",
    "editorial-report",
    "Lead with a dated story and byline. Set body text near 65 characters per line, separate notes from the reading column and end with related reporting.",
  ],
  [
    "hospitality",
    "restaurant hotel booking hospitality cafe",
    "restaurants-food",
    "place-carries-it",
    "Pair an authentic place photograph with hours and location in live text. Put availability before the reservation form and provide a contact route when full.",
  ],
  [
    "shop",
    "commerce shop store catalog collection",
    "ecommerce-dtc",
    "specimen-catalogue",
    "Lead with comparable products, price and availability. Keep crops consistent, carry selected variants into the cart and preserve the list on return.",
  ],
  [
    "portfolio",
    "portfolio studio creative agency photographer",
    "portfolios",
    "contact-sheet",
    "Use one decisive project crop followed by an indexed sequence. Pair each project with role, constraints and outcome. Keep credits and contact legible.",
  ],
  [
    "service",
    "public service government eligibility permit municipal",
    "government-public",
    "quiet-instrument",
    "Start with eligibility and required documents. Set expectations for time and cost, provide assisted routes and finish with a reference and next steps.",
  ],
  [
    "marketing",
    "marketing landing saas product launch homepage",
    "b2b-saas",
    "product-performs",
    "Show the actual product completing one job. Pair the promise with attributable evidence, disclose costs and offer one clear first action.",
  ],
] as const;

export function matchWorkflow(text: string) {
  const words = tokenize(text).map(stemTerm);
  const terms = new Set(words);
  const normalized = ` ${words.join(" ")} `;
  const scores = workflows
    .map((flow) => {
      const pair = flow.signals.every((group) =>
        group.split(" ").some((term) => terms.has(stemTerm(term))),
      );
      const cues = new Set(flow.cues.map((cue) => tokenize(cue).map(stemTerm).join(" ")));
      const score = [...cues].reduce(
        (n, cue) => n + (normalized.includes(` ${cue} `) ? cue.split(" ").length ** 2 : 0),
        pair ? 3 : 0,
      );
      return { flow, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  // Ambiguous single cues should not silently select a workflow.
  return scores[0]?.score === scores[1]?.score ? undefined : scores[0]?.flow;
}
