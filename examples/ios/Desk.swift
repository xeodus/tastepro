import SwiftUI

@main
struct NorthDesk: App {
    var body: some Scene {
        WindowGroup {
            TabView {
                Inbox().tabItem { Label("Inbox", systemImage: "tray") }
                Ledger().tabItem { Label("Settlement", systemImage: "list.bullet.rectangle") }
                Workspace().tabItem { Label("Workspace", systemImage: "square.grid.2x2") }
            }
        }
    }
}

struct Ticket: Identifiable {
    let id: Int
    let name: String
    let subject: String
    let message: String
    var draft = ""
    var replies: [String] = []
    var delivery = ""
}

struct Inbox: View {
    @State private var tickets = [
        Ticket(id: 0, name: "Mina Chen", subject: "Invoice copy",
               message: "Could you resend the invoice for PO 241 with our new billing address?"),
        Ticket(id: 1, name: "Eli Ross", subject: "Change pickup time",
               message: "Can we switch Thursday’s collection to 15:30?")
    ]
    @State private var selected: Int?
    @State private var offline = false

    var body: some View {
        NavigationSplitView {
            List(tickets, selection: $selected) { ticket in
                NavigationLink(value: ticket.id) {
                    VStack(alignment: .leading) {
                        Text(ticket.subject).font(.headline)
                        Text(ticket.name).foregroundStyle(.secondary)
                        if !ticket.draft.isEmpty { Text("Draft").font(.caption) }
                    }
                }.accessibilityIdentifier("ticket-\(ticket.id)")
            }.navigationTitle("Support inbox")
        } detail: {
            if let id = selected, let i = tickets.firstIndex(where: { $0.id == id }) {
                List {
                    Section(tickets[i].name) { Text(tickets[i].message) }
                    Section("Replies") {
                        ForEach(tickets[i].replies.indices, id: \.self) { n in
                            Text(tickets[i].replies[n])
                        }
                    }
                    Toggle("Simulate outage", isOn: $offline)
                    Text(tickets[i].delivery).accessibilityIdentifier("delivery")
                }
                .navigationTitle(tickets[i].subject)
                .safeAreaInset(edge: .bottom) {
                    VStack {
                        TextField("Reply", text: $tickets[i].draft, axis: .vertical)
                            .accessibilityIdentifier("draft")
                            .lineLimit(1...4).textFieldStyle(.roundedBorder)
                        Button("Send reply") {
                            if offline {
                                tickets[i].delivery = "Delivery failed. Draft saved. Retry when connected."
                            } else {
                                tickets[i].replies.append(tickets[i].draft)
                                tickets[i].draft = ""
                                tickets[i].delivery = "Reply sent"
                            }
                        }
                        .disabled(tickets[i].draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .buttonStyle(.borderedProminent)
                    }.padding().background(.bar)
                }.id(id)
            } else {
                ContentUnavailableView("Select a ticket", systemImage: "tray")
            }
        }
    }
}

struct Ledger: View {
    @State private var matches = Set<String>()
    private let payouts = ["A17": 12500, "B04": 7500]
    private var remaining: Int {
        20000 - matches.reduce(0) { $0 + payouts[$1, default: 0] }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Bank 2094 · USD 200.00") {
                    LabeledContent("Unmatched", value: Double(remaining) / 100, format: .currency(code: "USD"))
                        .monospacedDigit()
                    if remaining == 0 { Text("Balanced") }
                }
                Section("Candidate payouts") {
                    ForEach(payouts.keys.sorted(), id: \.self) { id in
                        let matched = matches.contains(id)
                        LabeledContent(id, value: Double(payouts[id, default: 0]) / 100, format: .currency(code: "USD"))
                        Button((matched ? "Undo " : "Match ") + id) {
                            if matched { matches.remove(id) } else { matches.insert(id) }
                        }
                    }
                }
            }.navigationTitle("Settlement")
        }
    }
}

struct Workspace: View {
    var body: some View {
        NavigationStack {
            List {
                NavigationLink("Inventory") { StockReview() }
                NavigationLink("Checkout") { Pickup() }
                NavigationLink("Account") { PlanChange() }
                NavigationLink("Analytics") { Activity() }
            }.navigationTitle("Workspace")
        }
    }
}

struct StockReview: View {
    @State private var shortages = true
    @State private var attempts = 0
    var body: some View {
        List {
            Toggle("Only shortages", isOn: $shortages)
            Section("Warehouse 03 · Aisle D") {
                LabeledContent("Canvas · A17", value: attempts == 0 ? "12 short" : "Requested")
                if !shortages { LabeledContent("Ink · C21", value: "34 in stock") }
                LabeledContent("Linen · B04", value: ["7 short", "Blocked", "Requested"][attempts])
            }
            if attempts < 2 {
                Button(attempts == 0 ? "Request stock" : "Retry blocked item") {
                    attempts = min(attempts + 1, 2)
                }
            }
            Text(["2 below minimum", "1 requested · 1 blocked by supplier", "2 requested · 0 blocked"][attempts])
                .accessibilityIdentifier("stock-status")
        }.navigationTitle("Inventory")
    }
}

struct Pickup: View {
    @State private var name = ""
    @State private var error = false
    @State private var review = false
    @State private var confirmed = false
    var body: some View {
        Form {
            Section("Harbour Yard · Saturday, 10–12") {
                LabeledContent("Field notebook × 2", value: "$28")
                Text("Pay at collection. Bring matching ID.")
            }
            if confirmed {
                Text("Reserved for \(name) · R-141")
            } else if review {
                LabeledContent("Collecting", value: name)
                Button("Edit name") { review = false }
                Button("Confirm pickup") { confirmed = true }
            } else {
                TextField("Collection name", text: $name).textContentType(.name)
                if error { Text("Enter a collection name.").foregroundStyle(.red) }
                Button("Review order") {
                    name = name.trimmingCharacters(in: .whitespacesAndNewlines)
                    error = name.isEmpty
                    review = !error
                }
            }
        }.navigationTitle("Checkout")
    }
}

struct PlanChange: View {
    @State private var released = false
    @State private var review = false
    @State private var status = "Your new monthly price starts on 1 May."
    @State private var confirmed = false
    var body: some View {
        Form {
            Section("Forge & Finch") {
                LabeledContent("Collective", value: "$42 / month")
                LabeledContent("Studio · max 5 seats", value: "$24 / month")
                LabeledContent("Seats assigned", value: released ? "5" : "6")
            }
            Text(status)
            if !confirmed {
                Button(released ? "Undo release" : "Release unused seat") {
                    released.toggle()
                    review = false
                    status = "Review the updated seat count."
                }
                Button(review ? "Confirm change" : "Review change") {
                    if !released { status = "Remove one seat before switching to Studio." }
                    else if review { confirmed = true; status = "Studio starts 1 May · $24 per month" }
                    else { review = true; status = "Confirm 5 seats at $24 per month." }
                }
            }
        }.navigationTitle("Account")
    }
}

struct Activity: View {
    @State private var returns = false
    private var values: [Int] { returns ? [1, 3, 2, 2] : [42, 36, 55, 49] }
    var body: some View {
        List {
            Picker("Measure", selection: $returns) {
                Text("Sales").tag(false)
                Text("Returns").tag(true)
            }.pickerStyle(.segmented)
            Text(returns ? "8 returns · 2 fewer than March" : "182 sales · 16 more than March")
                .font(.headline).monospacedDigit()
            Section("April · Weekly counts") {
                ForEach(0..<4, id: \.self) { index in
                    LabeledContent("Week \(index + 1)", value: String(values[index]))
                }
            }
        }.navigationTitle("Analytics")
    }
}
