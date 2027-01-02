import XCTest

final class DeskTests: XCTestCase {
    func testDeliveryRecovery() {
        let app = XCUIApplication()
        app.launch()
        app.descendants(matching: .any)["ticket-0"].tap()
        let draft = app.descendants(matching: .any)["draft"]
        draft.tap()
        draft.typeText("Resent invoice")
        let outage = app.switches["Simulate outage"]
        outage.tap()
        app.buttons["Send reply"].tap()
        XCTAssertTrue(app.staticTexts["delivery"].label.contains("Draft saved"))
        outage.tap()
        app.buttons["Send reply"].tap()
        XCTAssertEqual(app.staticTexts["delivery"].label, "Reply sent")
        XCTAssertEqual(app.staticTexts.matching(identifier: "Resent invoice").count, 1)
    }

    func testSettlementUndo() {
        let app = XCUIApplication()
        app.launch()
        app.tabBars.buttons["Settlement"].tap()
        app.buttons["Match A17"].tap()
        app.buttons["Match B04"].tap()
        XCTAssertTrue(app.staticTexts["Balanced"].exists)
        app.buttons["Undo B04"].tap()
        XCTAssertTrue(app.buttons["Match B04"].exists)
        XCTAssertFalse(app.staticTexts["Balanced"].exists)
    }

    func testWorkspaceActions() {
        let app = XCUIApplication()
        app.launch()
        app.tabBars.buttons["Workspace"].tap()

        func check(_ text: String) {
            XCTAssertTrue(app.staticTexts[text].waitForExistence(timeout: 3))
        }
        app.buttons["Inventory"].tap()
        app.buttons["Request stock"].tap()
        check("1 requested · 1 blocked by supplier")
        app.buttons["Retry blocked item"].tap()
        check("2 requested · 0 blocked")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        app.buttons["Checkout"].tap()
        app.buttons["Review order"].tap()
        check("Enter a collection name.")
        let name = app.textFields["Collection name"]
        name.tap()
        name.typeText("Lea Roy")
        app.buttons["Review order"].tap()
        app.buttons["Confirm pickup"].tap()
        check("Reserved for Lea Roy · R-141")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        app.buttons["Account"].tap()
        app.buttons["Review change"].tap()
        check("Remove one seat before switching to Studio.")
        app.buttons["Release unused seat"].tap()
        app.buttons["Review change"].tap()
        app.buttons["Confirm change"].tap()
        check("Studio starts 1 May · $24 per month")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        app.buttons["Analytics"].tap()
        app.buttons["Returns"].tap()
        check("8 returns · 2 fewer than March")
    }
}
