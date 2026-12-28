package com.rupeshvastralaya.merchant

import android.content.Context
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class MerchantFlowTest {
    @get:Rule val compose = createComposeRule()

    @Test
    fun adminApprovesRequestAndControlsMerchantAccess() {
        val gateway = show()
        compose.onNodeWithText("Admin", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Merchant approvals").assertIsDisplayed()
        compose.onNodeWithText("Approve request").performClick()
        compose.onAllNodesWithText("Approve request").onLast().performClick()
        compose.runOnIdle { assertEquals("approved", gateway.record.status) }
        compose.onNodeWithText("Merchants", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Suspend access").performClick()
        compose.onAllNodesWithText("Suspend access").onLast().performClick()
        compose.onNodeWithText("Suspended").assertIsDisplayed()
        compose.onNodeWithText("Restore access").performClick()
        compose.onAllNodesWithText("Restore access").onLast().performClick()
        compose.onNodeWithText("Approved").assertIsDisplayed()
        compose.onNodeWithContentDescription("Account").performClick()
        compose.onNodeWithText("Sign out").performClick()
        compose.onNodeWithText("Continue with Google").assertIsDisplayed()
    }

    @Test
    fun adminAddsCompanyAndFillsItsFiveGmailSlots() {
        val gateway = show()
        compose.onNodeWithText("Admin", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Merchants", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Add company").performClick()
        compose.onNodeWithText("Company name").performTextReplacement("Demo Fixture Company")
        compose.onNodeWithText("Save company").performClick()
        compose.onNodeWithText("Demo Fixture Company").assertIsDisplayed()
        for (slot in 1..5) {
            if (slot > 1) compose.onNodeWithText("Add merchant Gmail", substring = false).performClick()
            compose.onNodeWithText("${slot - 1} of 5 Gmail slots used").assertIsDisplayed()
            compose.onNodeWithText("Merchant Gmail").performTextReplacement("merchant${slot}@gmail.com")
            compose.onNodeWithText("Approve Gmail").performClick()
        }
        compose.runOnIdle {
            assertEquals(List(5) { "fixture-company-2" }, gateway.addedGmails.map { it.companyId })
        }
        compose.onNodeWithText("Add merchant Gmail", substring = false).performClick()
        compose.onNodeWithText("5 of 5 Gmail slots used").assertIsDisplayed()
        compose.onNodeWithText("Merchant Gmail").performTextReplacement("sixth@gmail.com")
        compose.onNodeWithText("Approve Gmail").assertIsNotEnabled()
    }

    @Test
    fun merchantAdjustsStockEditsProductUpdatesAnOrderAndSavesSettings() {
        val gateway = show()
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Store overview").assertIsDisplayed()
        compose.onNodeWithText("Inventory", useUnmergedTree = true).performClick()
        compose.onNodeWithContentDescription("Increase stock for Cotton Kurta").performClick()
        compose.runOnIdle { assertEquals(5, gateway.product.stock) }
        compose.onNodeWithContentDescription("Edit Cotton Kurta").performClick()
        val form = compose.onNode(hasScrollAction())
        form.performScrollToNode(hasText("Publish in Explorer"))
        form.performTouchInput { swipeUp(startY = height * .75f, endY = height * .57f, durationMillis = 500) }
        compose.onNode(hasText("Choose colours", substring = false) and hasClickAction()).assertIsDisplayed().performClick()
        compose.onNode(isDialog()).assertExists()
        compose.onNodeWithText("Maroon").performScrollTo().assertIsDisplayed().performClick()
        compose.onNodeWithText("Done").performClick()
        compose.onNodeWithText("Maroon").assertExists()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Product name"))
        compose.onNodeWithText("Product name").performTextReplacement("Cotton Kurta Updated")
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Save product"))
        compose.onNodeWithText("Save product").performClick()
        compose.runOnIdle {
            assertEquals("Cotton Kurta Updated", gateway.product.name)
            assertEquals(listOf(ProductColor("Maroon", "#800000")), gateway.product.colors)
        }
        compose.onNodeWithText("Orders", useUnmergedTree = true).performClick()
        compose.onNodeWithText("RV-1001", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Update order status").performClick()
        compose.onNodeWithText("Packed").performClick()
        compose.onNodeWithText("Save status").performClick()
        compose.runOnIdle { assertEquals("Packed", gateway.order.status) }
        compose.onNodeWithContentDescription("Go back").performClick()
        compose.onNodeWithText("More", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Customers", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Test Customer").assertIsDisplayed()
        compose.onNodeWithContentDescription("Go back").performClick()
        compose.onNodeWithText("Sales reports", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Orders by status").assertIsDisplayed()
        compose.onNodeWithContentDescription("Go back").performClick()
        compose.onNodeWithText("Store settings", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Store name").performTextReplacement("Native Test Store")
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Save store settings"))
        compose.onNodeWithText("Save store settings").performClick()
        compose.runOnIdle { assertEquals("Native Test Store", gateway.settings.storeName) }
    }

    @Test
    fun unapprovedMerchantCanRequestAccessWithoutEnteringWorkspace() {
        val gateway = show(approved = false)
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Request merchant access").assertIsDisplayed().performClick()
        compose.onNodeWithText("Request sent.", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Store overview").assertDoesNotExist()
        compose.runOnIdle { assertEquals("pending", gateway.record.status) }
    }

    @Test
    fun merchantAddsMeasuredStockAndChoosesPrivateDraft() {
        val gateway = show()
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Inventory", useUnmergedTree = true).performClick()
        compose.onNodeWithContentDescription("Edit Cotton Kurta").performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("By the metre"))
        compose.onNodeWithText("By the metre").performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Add roll or remnant"))
        compose.onNodeWithText("Add roll or remnant").performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Roll label"))
        compose.onNodeWithText("Roll label").performTextReplacement("Blue roll")
        compose.onNodeWithText("Available length (cm)").performTextReplacement("350")
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Publish in Explorer"))
        compose.onNode(isToggleable() and hasAnySibling(hasText("Publish in Explorer"))).performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Save product"))
        compose.onNodeWithText("Save product").performClick()
        compose.runOnIdle {
            assertEquals("fabric", gateway.product.inventory?.kind)
            assertEquals(350, gateway.product.inventory?.rows?.single()?.available)
            assertEquals("draft", gateway.product.publication)
        }
    }

    @Test
    fun adminResolvesOrderAfterSuspension() {
        val gateway = show()
        compose.onNodeWithText("Admin", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Continue with Google").performClick()
        compose.onNodeWithText("Merchants", useUnmergedTree = true).performClick()
        compose.onNodeWithText("Approve request").performClick()
        compose.onAllNodesWithText("Approve request").onLast().performClick()
        compose.onNodeWithText("Suspend access").performClick()
        compose.onAllNodesWithText("Suspend access").onLast().performClick()
        compose.onNodeWithText("Open orders").performClick()
        compose.onNodeWithText("RV-1001").performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Cancelled"))
        compose.onNodeWithText("Cancelled").performClick()
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Reason for action"))
        compose.onNodeWithText("Reason for action").performTextReplacement("Verified with shop owner")
        compose.onNode(hasScrollAction()).performScrollToNode(hasText("Apply action"))
        compose.onNodeWithText("Apply action").performClick()
        compose.runOnIdle {
            assertEquals("Cancelled", gateway.order.status)
            assertEquals("Verified with shop owner", gateway.resolutionReason)
        }
    }

    private fun show(approved: Boolean = true): FixtureGateway {
        val gateway = FixtureGateway(approved)
        compose.setContent {
            val model = androidx.compose.runtime.remember { MerchantViewModel(gateway) }
            RupeshTheme { MerchantApp(model) }
        }
        return gateway
    }
}

private class FixtureGateway(private val approved: Boolean) : MerchantGateway {
    var record = MerchantRecord("request-1", "Fixture Merchant", "fixture@gmail.com", "pending")
    val addedGmails = mutableListOf<MerchantRecord>()
    private val companyDirectory = mutableListOf(MerchantCompany("fixture-company-1", "Fixture Company", 5))
    var product = Product(id = "product-1", name = "Cotton Kurta", price = 499.0, originalPrice = 599.0, stock = 4)
    var order = MerchantOrder("order-1", "RV-1001", "15 Dec 2026", "Test Customer", "test@example.test", "",
        "Hajipur, Bihar", 499.0, 0.0, "Cash on Delivery", "Cash on Delivery", "Order Placed",
        listOf(OrderLine("Cotton Kurta", 1, 499.0, "M")))
    var settings = StoreSettings(storeName = "Test Store")
    var resolutionReason = ""

    override suspend fun restore(): MerchantSession? = null
    override suspend fun signIn(context: Context, role: PortalRole): MerchantSession {
        if (!approved && role == PortalRole.Merchant) throw ApiFailure(403, "MERCHANT_APPROVAL_REQUIRED", "Approval is required.")
        return MerchantSession(role, "Test Operator", "operator@example.test")
    }
    override suspend fun signOut() = Unit
    override suspend fun requestAccess() = record
    override suspend fun merchants() = listOf(record) + addedGmails
    override suspend fun companies() = companyDirectory.toList()
    override suspend fun createCompany(name: String): MerchantCompany {
        val company = MerchantCompany("fixture-company-" + (companyDirectory.size + 1), name, 5)
        companyDirectory.add(company)
        return company
    }
    override suspend fun approve(name: String, email: String, companyId: String): MerchantRecord {
        if (email == record.email) {
            record = record.copy(name = name, status = "approved", companyId = companyId)
            return record
        }
        val approved = MerchantRecord("added-" + (addedGmails.size + 1), name.ifBlank { email }, email, "approved", companyId)
        addedGmails.add(approved)
        return approved
    }
    override suspend fun merchantAccess(id: String, suspended: Boolean): MerchantRecord {
        record = record.copy(status = if (suspended) "suspended" else "approved")
        return record
    }
    override suspend fun suspendedOrders(id: String) = listOf(order)
    override suspend fun resolveSuspendedOrder(merchantId: String, orderId: String, action: String, reason: String): MerchantOrder {
        resolutionReason = reason
        return changeOrderStatus(orderId, action)
    }
    override suspend fun workspace() = Workspace(listOf(product), listOf(order),
        listOf(MerchantCustomer("Test Customer", "", "test@example.test", "Hajipur", 1, 499.0)), settings)

    override suspend fun saveProduct(product: Product, expectedStock: Int?): Product {
        this.product = product
        return product
    }
    override suspend fun adjustStock(id: String, delta: Int): Product {
        product = product.copy(stock = product.stock + delta)
        return product
    }
    override suspend fun archiveProduct(id: String) = Unit
    override suspend fun changeOrderStatus(id: String, status: String): MerchantOrder {
        order = order.copy(status = status)
        return order
    }
    override suspend fun saveSettings(settings: StoreSettings): StoreSettings {
        this.settings = settings
        return settings
    }
}
