package design.desk

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.Rule
import org.junit.Test

class DeskTest {
    @get:Rule val ui = createAndroidComposeRule<MainActivity>()
    private fun select(label: String) = ui.onNodeWithText(label).performClick()
    private fun check(label: String) = ui.onNodeWithText(label).assertExists()

    @Test fun deliveryRecovery() {
        select("Invoice copy")
        ui.onNodeWithText("Reply").performTextInput("Resent invoice")
        select("Simulate outage")
        select("Send reply")
        check("Delivery failed. Draft saved.")
        select("Reconnect")
        select("Send reply")
        check("Reply sent")
        ui.onNodeWithText("You · Resent invoice", substring = true).assertExists()
    }
    @Test fun settlementUndo() {
        select("Settlement")
        select("Match A17 · USD 125.00")
        select("Match B04 · USD 75.00")
        check("Balanced")
        select("Undo B04 · USD 75.00")
        check("Unmatched $75.00")
    }
    @Test fun inventoryRecovery() {
        select("Workspace")
        select("Inventory")
        select("Request stock")
        check("1 requested · 1 blocked by supplier")
        select("Retry blocked item")
        check("2 requested · 0 blocked")
    }
    @Test fun checkoutRecovery() {
        select("Workspace")
        select("Checkout")
        select("Review order")
        check("Enter a collection name.")
        ui.onNodeWithText("Collection name").performTextInput("Lea Roy")
        select("Review order")
        select("Confirm pickup")
        check("Reserved for Lea Roy · R-141")
    }
    @Test fun billingConflict() {
        select("Workspace")
        select("Account")
        select("Review change")
        check("Remove one seat before switching to Studio.")
        select("Release unused seat")
        select("Review change")
        select("Confirm change")
        check("Studio starts 1 May · $24 per month")
    }
    @Test fun comparison() {
        select("Workspace")
        select("Analytics")
        select("Returns")
        check("8 returns · 2 fewer than March")
    }
}
