package design.desk

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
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
    var ledger by rememberSaveable { mutableStateOf(false) }
    var selected by rememberSaveable { mutableIntStateOf(-1) }
    val state = rememberSaveableStateHolder()
    Column(Modifier.safeDrawingPadding().imePadding().padding(16.dp)) {
        Row {
            TextButton(onClick = { ledger = false }) { Text("Inbox") }
            TextButton(onClick = { ledger = true }) { Text("Settlement") }
        }
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val wide = maxWidth >= 720.dp
            BackHandler(ledger || selected >= 0) {
                if (ledger) ledger = false else selected = -1
            }
            if (ledger) {
                state.SaveableStateProvider("ledger") { Ledger() }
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
