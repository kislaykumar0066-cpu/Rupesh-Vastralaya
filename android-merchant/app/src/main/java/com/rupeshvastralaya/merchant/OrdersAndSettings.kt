package com.rupeshvastralaya.merchant

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
internal fun OrdersScreen(orders: List<MerchantOrder>, open: (MerchantOrder) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("All") }
    val visible = orders.filter { order ->
        listOf(order.customer, order.number).any { it.contains(query.trim(), true) } && when (filter) {
            "Open" -> order.status !in listOf("Cancelled", "Delivered")
            "Completed" -> order.status == "Delivered"
            else -> true
        }
    }
    Page {
        item { ScreenHeading("Orders", orders.size.toString() + " orders in this workspace") }
        item { SearchField(query, { query = it }, "Search order or customer") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Open", "Completed").forEach { option ->
                    FilterChip(selected = option == filter, onClick = { filter = option }, label = { Text(option) })
                }
            }
        }
        if (visible.isEmpty()) item { EmptyState("No orders found", "New orders and their delivery updates will appear here.") }
        items(visible, key = MerchantOrder::id) { OrderCard(it) { open(it) } }
    }
}

@Composable
internal fun OrderCard(order: MerchantOrder, open: () -> Unit) {
    Panel(onClick = open) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(order.number.ifBlank { "Order" }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(order.customer, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Status(order.status)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(order.date, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(money(order.total), fontWeight = FontWeight.Bold, color = Indigo)
        }
    }
}

@Composable
internal fun OrderDetail(order: MerchantOrder, settings: StoreSettings, busy: Boolean, change: (MerchantOrder, String) -> Unit) {
    var editing by remember { mutableStateOf(false) }
    var selected by remember(order.status) { mutableStateOf(order.status) }
    val context = LocalContext.current
    val editable = order.availableActions().isNotEmpty()
    Page {
        item { ScreenHeading(order.number.ifBlank { "Order details" }, order.date) }
        item {
            Panel {
                Status(order.status)
                if (order.cutState.isNotBlank()) DetailLine("Fabric", order.cutState)
                DetailLine("Payment", listOf(order.payment, order.paymentStatus).filter(String::isNotBlank).distinct().joinToString(" · "))
                DetailLine("Total", money(order.total))
                if (order.discount > 0) DetailLine("Discount", money(order.discount))
                if (editable) Button(onClick = { selected = ""; editing = true }, enabled = !busy) { Text("Update order status") }
            }
        }
        item {
            Panel {
                Text("Customer and delivery", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                DetailLine("Customer", order.customer)
                DetailLine("Phone", order.phone)
                DetailLine("Email", order.email)
                DetailLine("Address", order.address)
            }
        }
        item {
            Panel {
                Text("Items", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                if (order.items.isEmpty()) Text("Item details are unavailable.")
                order.items.forEach { line ->
                    DetailLine(line.name + " · " + line.measure, money(line.amount))
                    if (line.rollLabel.isNotBlank()) Text("Roll " + line.rollLabel, style = MaterialTheme.typography.bodySmall)
                    if (line.variant.isNotBlank()) Text(line.variant, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        item {
            OutlinedButton(onClick = {
                val summary = buildString {
                    appendLine(order.shopName.ifBlank { settings.storeName.ifBlank { "Rupesh Merchant" } })
                    appendLine("Order " + order.number)
                    appendLine(order.date)
                    order.items.forEach { appendLine(it.name + " · " + it.measure + "   " + money(it.amount)) }
                    appendLine("Total " + money(order.total))
                    appendLine(order.payment)
                    append(order.status)
                }
                val intent = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, summary) }
                context.startActivity(Intent.createChooser(intent, "Share order summary"))
            }) {
                Icon(Icons.Outlined.Share, null, Modifier.size(17.dp))
                Spacer(Modifier.width(8.dp))
                Text("Share order summary")
            }
        }
    }
    if (editing) {
        val options = order.availableActions()
        AlertDialog(onDismissRequest = { editing = false }, title = { Text("Update order status") },
            text = {
                Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState())) {
                    options.forEach { option ->
                        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).selectable(selected == option, role = Role.RadioButton, onClick = { selected = option }), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = selected == option, onClick = null)
                            Text(option)
                        }
                    }
                }
            }, confirmButton = {
                Button(onClick = { editing = false; change(order, selected) }, enabled = selected in options && !busy) {
                    Text(if (selected == "Cancelled") "Cancel order" else "Save status")
                }
            }, dismissButton = { TextButton(onClick = { editing = false }) { Text("Back") } })
    }
}

@Composable
private fun DetailLine(label: String, value: String) {
    if (value.isBlank()) return
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(label, Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        Text(value, Modifier.weight(1.3f), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
    }
}

@Composable
internal fun CustomersScreen(customers: List<MerchantCustomer>) {
    var query by rememberSaveable { mutableStateOf("") }
    val visible = customers.filter { record ->
        listOf(record.name, record.email, record.phone).any { it.contains(query.trim(), true) }
    }
    Page {
        item { ScreenHeading("Customers", customers.size.toString() + " customers") }
        item { SearchField(query, { query = it }, "Search customers") }
        if (visible.isEmpty()) item { EmptyState("No customers found", "Customers linked to your store will appear here.") }
        items(visible) { customer ->
            Panel {
                Text(customer.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                DetailLine("Email", customer.email)
                DetailLine("Phone", customer.phone)
                DetailLine("Address", customer.address)
                DetailLine("Orders", customer.orders.toString())
                DetailLine("Total spent", money(customer.spent))
            }
        }
    }
}

@Composable
internal fun ReportsScreen(orders: List<MerchantOrder>, notify: (String) -> Unit) {
    val active = orders.filter { it.status != "Cancelled" }
    val fulfilled = orders.count { it.status == "Delivered" }
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            val written = withContext(Dispatchers.IO) {
                runCatching {
                    requireNotNull(resolver.openOutputStream(uri)).bufferedWriter(Charsets.UTF_8).use { it.write(orders.toCsv()) }
                }.isSuccess
            }
            notify(if (written) "Orders exported" else "The order export could not be written.")
        }
    }
    Page {
        item { ScreenHeading("Sales reports", "Order totals and fulfilment for this workspace.") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Metric("Order value", money(active.sumOf(MerchantOrder::total)), Modifier.weight(1f))
                Metric("Delivered", fulfilled.toString(), Modifier.weight(1f))
            }
        }
        item {
            Panel {
                Text("Orders by status", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                val totals = orders.groupingBy(MerchantOrder::status).eachCount().entries.sortedByDescending { it.value }
                if (totals.isEmpty()) Text("Sales activity will appear when your store receives orders.")
                totals.forEach { (status, count) ->
                    DetailLine(status, count.toString())
                    Box(Modifier.fillMaxWidth().height(6.dp).background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(5.dp))) {
                        Box(Modifier.fillMaxWidth(count.toFloat() / orders.size).fillMaxHeight().background(Saffron, RoundedCornerShape(5.dp)))
                    }
                }
            }
        }
        item {
            OutlinedButton(onClick = { export.launch("rupesh-orders.csv") }, enabled = orders.isNotEmpty()) {
                Icon(Icons.Outlined.KeyboardArrowDown, null, Modifier.size(18.dp))
                Spacer(Modifier.width(7.dp))
                Text("Export orders CSV")
            }
        }
    }
}

@Composable
internal fun StoreSettingsForm(current: StoreSettings, busy: Boolean, save: (StoreSettings) -> Unit) {
    var store by rememberSaveable(current.storeName) { mutableStateOf(current.storeName) }
    var email by rememberSaveable(current.email) { mutableStateOf(current.email) }
    var mobile by rememberSaveable(current.mobile) { mutableStateOf(current.mobile) }
    var gst by rememberSaveable(current.gstNumber) { mutableStateOf(current.gstNumber) }
    var address by rememberSaveable(current.address) { mutableStateOf(current.address) }
    var city by rememberSaveable(current.city) { mutableStateOf(current.city) }
    var region by rememberSaveable(current.state) { mutableStateOf(current.state) }
    var postal by rememberSaveable(current.pincode) { mutableStateOf(current.pincode) }
    var delivery by rememberSaveable(current.deliveryPincodes) { mutableStateOf(current.deliveryPincodes.joinToString(", ")) }
    Page {
        item { ScreenHeading("Store profile", "These details appear on your order summaries.") }
        item {
            Panel {
                MerchantField("Store name", store) { store = it.take(240) }
                MerchantField("Store email", email, keyboard = KeyboardType.Email) { email = it.take(240) }
                MerchantField("Phone", mobile, keyboard = KeyboardType.Phone) { mobile = it.take(240) }
                MerchantField("GST number", gst) { gst = it.take(240) }
                MerchantField("Address", address, lines = 2) { address = it.take(240) }
                MerchantField("City", city) { city = it.take(240) }
                MerchantField("State", region) { region = it.take(240) }
                MerchantField("PIN code", postal, keyboard = KeyboardType.Number) { postal = it.take(15) }
                MerchantField("Delivery PIN codes, separated by commas", delivery, lines = 2) { delivery = it.take(850) }
                Button(onClick = { save(StoreSettings(store.trim(), email.trim(), mobile.trim(), gst.trim(), address.trim(),
                    city.trim(), region.trim(), postal.trim(), delivery.split(",").map(String::trim).filter(String::isNotBlank))) }, enabled = !busy) {
                    Text("Save store settings")
                }
            }
        }
    }
}

@Composable
internal fun SuspendedOrderScreen(merchant: MerchantRecord, orders: List<MerchantOrder>, busy: Boolean,
    save: (String, String, String) -> Unit) {
    var orderId by rememberSaveable { mutableStateOf("") }
    var action by rememberSaveable { mutableStateOf("") }
    var reason by rememberSaveable { mutableStateOf("") }
    val order = orders.find { it.id == orderId }
    Page {
        item { ScreenHeading("Open orders", merchant.name) }
        if (orders.isEmpty()) item { Text(if (busy) "Loading open orders…" else "No open orders for this shop.") }
        orders.forEach { entry ->
            item(key = entry.id) { Panel(onClick = { orderId = entry.id; action = ""; reason = "" }) {
                Text(entry.number, style = MaterialTheme.typography.titleMedium)
                Status(entry.status)
            } }
        }
        if (order != null) item {
            Panel {
                Text(order.customer + " · " + order.phone)
                Text(order.address)
                order.items.forEach { line ->
                    Text(line.name + " · " + line.measure + if (line.rollLabel.isBlank()) "" else " · " + line.rollLabel)
                }
                order.availableActions().forEach { option ->
                    OutlinedButton(onClick = { action = option }, enabled = !busy) {
                        Text(if (action == option) "Selected: " + option else option)
                    }
                }
                MerchantField("Reason for action", reason, lines = 2) { reason = it.take(500) }
                Button(onClick = { save(order.id, action, reason.trim()); action = ""; reason = "" },
                    enabled = !busy && action.isNotBlank() && reason.trim().length >= 5) { Text("Apply action") }
            }
        }
    }
}
