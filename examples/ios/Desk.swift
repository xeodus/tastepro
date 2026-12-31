import SwiftUI

@main
struct NorthDesk: App {
    var body: some Scene {
        WindowGroup {
            TabView {
                Inbox().tabItem { Label("Inbox", systemImage: "tray") }
                Ledger().tabItem { Label("Settlement", systemImage: "list.bullet.rectangle") }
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
                }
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
