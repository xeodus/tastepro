package design.desk

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import java.text.NumberFormat
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
                Surface(Modifier.fillMaxSize()) { Desk() }
            }
        }
    }
}

private val titles = listOf("Invoice copy", "Change pickup time")
private val messages = listOf(
    "Mina Chen · Could you resend the invoice for PO 241 with our new billing address?",
    "Eli Ross · Can we switch Thursday’s collection to 15:30?"
)

@Composable
private fun Desk() {
    var workspace by rememberSaveable { mutableStateOf("Inbox") }
    var selected by rememberSaveable { mutableIntStateOf(-1) }
    val state = rememberSaveableStateHolder()
    Column(Modifier.safeDrawingPadding().imePadding().padding(16.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState())) {
            listOf("Inbox", "Settlement", "Workspace").forEach { section ->
                TextButton(onClick = { workspace = section }) { Text(section) }
            }
        }
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val wide = maxWidth >= 720.dp
            BackHandler(workspace != "Inbox" || selected >= 0) {
                workspace = when (workspace) {
                    "Inbox" -> { selected = -1; "Inbox" }
                    "Settlement", "Workspace" -> "Inbox"
                    else -> "Workspace"
                }
            }
            if (workspace != "Inbox") {
                state.SaveableStateProvider(workspace) {
                    if (workspace == "Settlement") Ledger()
                    else Workspace(workspace) { workspace = it }
                }
            } else Row {
                if (wide || selected < 0) {
                    Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                        Text("Support inbox", style = MaterialTheme.typography.headlineSmall)
                        titles.forEachIndexed { i, title ->
                            TextButton(onClick = { selected = i },
                                modifier = Modifier.fillMaxWidth().semantics { this.selected = selected == i }
                            ) { Text(title) }
                        }
                    }
                }
                if (selected >= 0) {
                    val id = selected
                    Column(Modifier.weight(2f).verticalScroll(rememberScrollState()).padding(8.dp)) {
                        if (!wide) TextButton(onClick = { selected = -1 }) { Text("All tickets") }
                        state.SaveableStateProvider(id) { ThreadDetail(id) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ThreadDetail(id: Int) {
    var draft by rememberSaveable { mutableStateOf("") }
    var replies by rememberSaveable { mutableStateOf("") }
    var offline by rememberSaveable { mutableStateOf(false) }
    var status by rememberSaveable { mutableStateOf("") }
    Text(titles[id], style = MaterialTheme.typography.headlineSmall)
    Text(messages[id], Modifier.padding(vertical = 12.dp))
    Text(replies)
    OutlinedTextField(draft, { draft = it }, label = { Text("Reply") }, maxLines = 4)
    TextButton(onClick = { offline = !offline }) {
        Text(if (offline) "Reconnect" else "Simulate outage")
    }
    Button(enabled = draft.isNotBlank(), onClick = {
        if (offline) status = "Delivery failed. Draft saved."
        else {
            replies += "You · $draft\n"
            draft = ""
            status = "Reply sent"
        }
    }) { Text("Send reply") }
    Text(status, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

@Composable
private fun Ledger() {
    var a by rememberSaveable { mutableStateOf(false) }
    var b by rememberSaveable { mutableStateOf(false) }
    val remaining = 20000 - (if (a) 12500 else 0) - (if (b) 7500 else 0)
    val amount = NumberFormat.getCurrencyInstance(Locale.US).format(remaining / 100.0)
    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("Settlement", style = MaterialTheme.typography.headlineMedium)
        Text("Bank 2094 · USD 200.00")
        Text(if (remaining == 0) "Balanced" else "Unmatched $amount",
            Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Button(onClick = { a = !a }) { Text((if (a) "Undo" else "Match") + " A17 · USD 125.00") }
        Button(onClick = { b = !b }) { Text((if (b) "Undo" else "Match") + " B04 · USD 75.00") }
    }
}

@Composable
private fun Workspace(section: String, navigate: (String) -> Unit) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(section, style = MaterialTheme.typography.headlineMedium)
        when (section) {
            "Inventory" -> StockReview()
            "Checkout" -> Pickup()
            "Account" -> PlanChange()
            "Analytics" -> ActivitySummary()
            else -> listOf("Inventory", "Checkout", "Account", "Analytics").forEach { name ->
                OutlinedButton(onClick = { navigate(name) }, modifier = Modifier.fillMaxWidth()) {
                    Text(name)
                }
            }
        }
    }
}

@Composable
private fun Feedback(message: String) {
    Text(message, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

@Composable
private fun StockReview() {
    var step by rememberSaveable { mutableIntStateOf(0) }
    var onlyShortages by rememberSaveable { mutableStateOf(true) }
    Text("Warehouse 03 · Aisle D")
    Row {
        Switch(onlyShortages, { onlyShortages = it }, Modifier.semantics { contentDescription = "Only shortages" })
        Text("Only shortages", Modifier.padding(12.dp))
    }
    Text("Canvas · A17 · " + if (step == 0) "12 short" else "Requested")
    if (!onlyShortages) Text("Ink · C21 · 34 in stock")
    Text("Linen · B04 · " + listOf("7 short", "Blocked", "Requested")[step])
    if (step < 2) {
        Button(onClick = { step = minOf(step + 1, 2) }) {
            Text(if (step == 0) "Request stock" else "Retry blocked item")
        }
    }
    Feedback(listOf("2 below minimum", "1 requested · 1 blocked by supplier", "2 requested · 0 blocked")[step])
}

@Composable
private fun Pickup() {
    var name by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf(false) }
    var step by rememberSaveable { mutableIntStateOf(0) }
    Text("Harbour Yard · Saturday, 10–12")
    Text("Field notebook × 2 · USD 28", style = MaterialTheme.typography.titleLarge)
    Text("Pay at collection. Bring matching ID.")
    when (step) {
        0 -> {
            OutlinedTextField(name, { name = it; error = false }, label = { Text("Collection name") },
                singleLine = true, isError = error)
            if (error) Feedback("Enter a collection name.")
            Button(onClick = {
                name = name.trim()
                error = name.isEmpty()
                if (!error) step = 1
            }) { Text("Review order") }
        }
        1 -> {
            Text("Collecting · $name")
            TextButton(onClick = { step = 0 }) { Text("Edit name") }
            Button(onClick = { step = 2 }) { Text("Confirm pickup") }
        }
        else -> Feedback("Reserved for $name · R-141")
    }
}

@Composable
private fun PlanChange() {
    var released by rememberSaveable { mutableStateOf(false) }
    var review by rememberSaveable { mutableStateOf(false) }
    var confirmed by rememberSaveable { mutableStateOf(false) }
    var status by rememberSaveable { mutableStateOf("Your new monthly price starts on 1 May.") }
    Text("Forge & Finch · Collective · USD 42")
    Text("Studio · 5 seats · USD 24 per month")
    Text(if (released) "5 assigned" else "6 assigned · 1 unused")
    Feedback(status)
    if (!confirmed) {
        TextButton(onClick = {
            released = !released
            review = false
            status = "Review the updated seat count."
        }) { Text(if (released) "Undo release" else "Release unused seat") }
        Button(onClick = {
            if (!released) status = "Remove one seat before switching to Studio."
            else if (review) {
                confirmed = true
                status = "Studio starts 1 May · $24 per month"
            } else {
                review = true
                status = "Confirm 5 seats at $24 per month."
            }
        }) { Text(if (review) "Confirm change" else "Review change") }
    }
}

@Composable
private fun ActivitySummary() {
    var returns by rememberSaveable { mutableStateOf(false) }
    Row {
        TextButton(onClick = { returns = false }) { Text("Sales") }
        TextButton(onClick = { returns = true }) { Text("Returns") }
    }
    Feedback(if (returns) "8 returns · 2 fewer than March" else "182 sales · 16 more than March")
    Text("April · Weekly counts", style = MaterialTheme.typography.titleMedium)
    val values = if (returns) listOf(1, 3, 2, 2) else listOf(42, 36, 55, 49)
    values.forEachIndexed { i, value ->
        Text("Week ${i + 1} · $value")
        LinearProgressIndicator(progress = { value.toFloat() / values.max() },
            modifier = Modifier.fillMaxWidth().clearAndSetSemantics {})
    }
}
