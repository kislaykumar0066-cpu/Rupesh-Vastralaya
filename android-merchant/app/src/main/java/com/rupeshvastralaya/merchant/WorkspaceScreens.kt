package com.rupeshvastralaya.merchant

import android.net.Uri
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.List
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage

@Composable
internal fun Page(content: LazyListScope.() -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(
            Modifier.widthIn(max = 1060.dp).fillMaxWidth(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 12.dp, bottom = 26.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp), content = content
        )
    }
}

@Composable
internal fun ScreenHeading(title: String, support: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        if (!support.isNullOrBlank()) Text(support, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
internal fun Panel(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(17.dp)
    val outline = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    val color = MaterialTheme.colorScheme.surfaceContainerLow
    val inside: @Composable () -> Unit = {
        Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
    if (onClick != null) Surface(onClick, modifier.fillMaxWidth(), shape = shape, color = color, border = outline, content = inside)
    else Surface(modifier.fillMaxWidth(), shape = shape, color = color, border = outline, content = inside)
}

@Composable
internal fun Status(text: String) {
    val color = when (text.lowercase()) {
        "active", "delivered", "in stock" -> Evergreen.copy(alpha = .13f)
        "suspended", "cancelled", "out of stock" -> MaterialTheme.colorScheme.errorContainer
        else -> SoftSaffron
    }
    Surface(color = color, shape = RoundedCornerShape(8.dp)) {
        Text(text.replaceFirstChar { it.titlecase() }, Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
internal fun SearchField(value: String, update: (String) -> Unit, label: String) {
    OutlinedTextField(value, update, Modifier.fillMaxWidth(), singleLine = true,
        leadingIcon = { Icon(Icons.Outlined.Search, null) }, label = { Text(label) }, shape = RoundedCornerShape(14.dp))
}

@Composable
internal fun AdminBoard(
    state: MerchantUi, model: MerchantViewModel, pending: Boolean,
    openOrders: (MerchantRecord) -> Unit, addCompany: () -> Unit, addGmail: () -> Unit
) {
    val requests = state.merchants.count { it.status == "pending" }
    val visible = if (pending) state.merchants.filter { it.status == "pending" } else state.merchants
    var search by rememberSaveable { mutableStateOf("") }
    val filtered = visible.filter { search.isBlank() || it.name.contains(search.trim(), true) || it.email.contains(search.trim(), true) }
    var selected by remember { mutableStateOf<MerchantRecord?>(null) }
    Page {
        item {
            if (pending) HeroPanel("Admin workspace", "Merchant approvals", if (requests == 1) "1 request awaiting review" else requests.toString() + " requests awaiting review")
            else ScreenHeading("Merchant directory", "Manage access for your merchant accounts.")
        }
        if (!pending || state.companies.isEmpty()) {
            item { AddAction("Add company", addCompany, enabled = !state.busy) }
        }
        item { AddAction("Add merchant Gmail", addGmail, enabled = !state.busy) }
        if (!pending) item { SearchField(search, { search = it }, "Search merchants") }
        if (filtered.isEmpty()) item {
            EmptyState(if (search.isBlank() && pending) "No pending requests" else "No merchants found",
                if (pending) "Merchant requests will appear here for review." else "Add a merchant or try another search.")
        }
        items(filtered, key = MerchantRecord::id) { merchant ->
            Panel {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(merchant.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(merchant.email, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                        state.companies.find { it.id == merchant.companyId }?.let { company ->
                            Text(company.name, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                    Status(merchant.status)
                }
                if (merchant.status == "suspended" && (merchant.companyId.isEmpty() || state.activeGmails(merchant.companyId) == 0)) TextButton(onClick = { openOrders(merchant) }, enabled = !state.busy) {
                    Text("Open orders")
                }
                TextButton(onClick = { selected = merchant }, enabled = !state.busy) {
                    Text(when (merchant.status) {
                        "pending" -> "Approve request"
                        "suspended" -> "Restore access"
                        else -> "Suspend access"
                    })
                }
            }
        }
    }
    selected?.let { record ->
        val approval = record.status == "pending"
        val restoration = record.status == "suspended"
        val action = if (approval) "Approve request" else if (restoration) "Restore access" else "Suspend access"
        var companyId by rememberSaveable(record.id) { mutableStateOf(state.companies.firstOrNull()?.id.orEmpty()) }
        val company = state.companies.find { it.id == if (approval) companyId else record.companyId }
        val available = company != null && state.activeGmails(company.id) < company.limit
        AlertDialog(onDismissRequest = { selected = null }, title = { Text(action) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (approval || restoration) record.email + " will be able to sign in to the merchant app."
                        else record.email + " will lose access to their merchant workspace.")
                    if (approval && state.companies.isNotEmpty()) CompanyPicker(state, companyId) { companyId = it }
                    if (approval && state.companies.isEmpty()) Text("Add a company before approving this Gmail.")
                    if (company != null && !available && (approval || restoration)) Text("Suspend a Gmail to free a slot.")
                }
            },
            confirmButton = {
                Button(
                    enabled = !state.busy && (!approval || available) && (!restoration || company == null || available),
                    onClick = {
                        selected = null
                        if (approval) model.approve(record.name, record.email, companyId) {}
                        else model.changeAccess(record, !restoration)
                    }
                ) { Text(action) }
            }, dismissButton = { TextButton(onClick = { selected = null }) { Text("Cancel") } })
    }
}

@Composable
internal fun AddCompanyForm(busy: Boolean, save: (String) -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    Page {
        item { ScreenHeading("New company", "Create a shared workspace for approved Gmail accounts.") }
        item {
            Panel {
                OutlinedTextField(name, { name = it.take(120) }, Modifier.fillMaxWidth(), label = { Text("Company name") }, singleLine = true)
                Button(onClick = { save(name.trim()) }, enabled = !busy && name.isNotBlank()) { Text("Save company") }
            }
        }
    }
}

@Composable
internal fun ApproveForm(state: MerchantUi, initialCompany: String, addCompany: () -> Unit, save: (String, String) -> Unit) {
    var email by rememberSaveable { mutableStateOf("") }
    var companyId by rememberSaveable(initialCompany) {
        mutableStateOf(initialCompany.takeIf { id -> state.companies.any { it.id == id } } ?: state.companies.firstOrNull()?.id.orEmpty())
    }
    val company = state.companies.find { it.id == companyId }
    val gmail = email.trim()
    val validGmail = android.util.Patterns.EMAIL_ADDRESS.matcher(gmail).matches() && gmail.endsWith("@gmail.com", ignoreCase = true)
    Page {
        item { ScreenHeading("Approve by email", "Approved Gmail accounts share the company workspace.") }
        item {
            Panel {
                if (state.companies.isEmpty()) {
                    Text("Add a company before approving a Gmail.")
                    Button(onClick = addCompany, enabled = !state.busy) { Text("Add company") }
                } else {
                    CompanyPicker(state, companyId) { companyId = it }
                    OutlinedTextField(email, { email = it.take(254) }, Modifier.fillMaxWidth(), label = { Text("Merchant Gmail") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
                    Button(onClick = { save(gmail, companyId) },
                        enabled = !state.busy && validGmail && company != null && state.activeGmails(companyId) < company.limit) {
                        Text("Approve Gmail")
                    }
                }
            }
        }
    }
}

private fun MerchantUi.activeGmails(companyId: String): Int =
    merchants.count { it.companyId == companyId && it.status in listOf("active", "approved") }

@Composable
private fun CompanyPicker(state: MerchantUi, companyId: String, select: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val active = state.companies.find { it.id == companyId }
    Box {
        OutlinedButton(onClick = { open = true }, enabled = !state.busy) {
            Text(active?.name ?: "Choose company")
            Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = "Choose company")
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            state.companies.forEach { company ->
                DropdownMenuItem(text = { Text(company.name) }, onClick = { select(company.id); open = false })
            }
        }
    }
    if (active != null) Text(
        "${state.activeGmails(active.id)} of ${active.limit} Gmail slots used",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
}

@Composable
private fun HeroPanel(label: String, title: String, detail: String) {
    Surface(shape = RoundedCornerShape(24.dp), color = Indigo) {
        Column(Modifier.fillMaxWidth().padding(22.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text(label, color = SoftSaffron, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
            Text(title, color = androidx.compose.ui.graphics.Color.White, fontFamily = FontFamily.Serif,
                style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
            Text(detail, color = androidx.compose.ui.graphics.Color(0xFFE7E2FA))
        }
    }
}

@Composable
internal fun OverviewScreen(workspace: Workspace, add: () -> Unit, inventory: () -> Unit, order: (MerchantOrder) -> Unit) {
    val low = workspace.products.count { it.stock in 1..12 }
    val active = workspace.orders.count { it.status !in listOf("Delivered", "Cancelled") }
    Page {
        item {
            HeroPanel("Store overview", workspace.settings.storeName.ifBlank { "Your merchant workspace" },
                if (active == 1) "1 order to fulfil" else active.toString() + " orders to fulfil")
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Metric("Products", workspace.products.size.toString(), Modifier.weight(1f))
                Metric("Low stock", low.toString(), Modifier.weight(1f))
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                AddAction("Add product", add)
                TextButton(onClick = inventory) { Text("View inventory") }
            }
        }
        item { Text("Recent orders", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
        if (workspace.orders.isEmpty()) item {
            EmptyState("No orders yet", "Orders for your store will appear here.")
        }
        items(workspace.orders.take(5), key = MerchantOrder::id) { OrderCard(it) { order(it) } }
    }
}

@Composable
internal fun Metric(label: String, value: String, modifier: Modifier = Modifier) {
    Panel(modifier) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Indigo)
    }
}

@Composable
internal fun InventoryScreen(
    products: List<Product>, busy: Boolean, adjust: (Product, Int) -> Unit, edit: (Product) -> Unit, add: () -> Unit
) {
    var query by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("All") }
    val rows = products.filter { product ->
        val matches = listOf(product.name, product.category, product.subcategory).any { it.contains(query.trim(), true) }
        matches && when (filter) { "Low stock" -> product.stock in 1..12; "Out of stock" -> product.stock == 0; else -> true }
    }
    Page {
        item { ScreenHeading("Inventory", products.size.toString() + " products") }
        item { AddAction("Add product", add, enabled = !busy) }
        item { SearchField(query, { query = it }, "Search products") }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Low stock", "Out of stock").forEach { option ->
                    FilterChip(selected = filter == option, onClick = { filter = option }, label = { Text(option) })
                }
            }
        }
        if (rows.isEmpty()) item {
            EmptyState(if (products.isEmpty()) "No products yet" else "No matching products",
                if (products.isEmpty()) "Add your first product to start managing stock." else "Try another search or filter.")
        }
        items(rows, key = Product::id) { product ->
            Panel {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(11.dp), verticalAlignment = Alignment.CenterVertically) {
                    ProductThumb(product.images.firstOrNull(), Modifier.size(53.dp))
                    Column(Modifier.weight(1f)) {
                        Text(product.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text(product.category + " · " + money(product.price) + if (product.inventory?.kind == "fabric") "/m" else "", style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    IconButton(onClick = { edit(product) }, enabled = !busy) { Icon(Icons.Outlined.Edit, "Edit " + product.name) }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Status(when { product.stock == 0 -> "Out of stock"; product.stock <= 12 -> "Low stock"; else -> "In stock" })
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { adjust(product, -1) }, enabled = !busy && product.inventory == null && product.stock > 0) {
                            Icon(Icons.Outlined.KeyboardArrowDown, "Decrease stock for " + product.name)
                        }
                        Text(if (product.inventory?.kind == "fabric") metres(product.stock) else product.stock.toString(), fontWeight = FontWeight.Bold)
                        IconButton(onClick = { adjust(product, 1) }, enabled = !busy && product.inventory == null && product.stock < 1000000) {
                            Icon(Icons.Outlined.Add, "Increase stock for " + product.name)
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ProductThumb(image: String?, modifier: Modifier = Modifier) {
    val asset = remember(image) {
        when {
            image.isNullOrEmpty() -> null
            image.startsWith("data:image/") -> runCatching { Base64.decode(image.substringAfter(","), Base64.DEFAULT) }.getOrNull()
            image.startsWith("/") && !image.startsWith("//") -> FirebaseMerchantGateway.Origin + image
            Uri.parse(image).scheme == "https" -> image
            else -> null
        }
    }
    Surface(modifier.clip(RoundedCornerShape(11.dp)), color = MaterialTheme.colorScheme.surfaceContainer) {
        Box(contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.List, null, tint = MaterialTheme.colorScheme.outline)
            if (asset != null) AsyncImage(asset, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        }
    }
}

@Composable
internal fun MoreScreen(session: MerchantSession, navigate: (String) -> Unit) {
    Page {
        item { ScreenHeading("Store tools", session.email) }
        listOf(
            Triple("customers", "Customers", "View contact and order history"),
            Triple("reports", "Sales reports", "Review totals and export orders"),
            Triple("settings", "Store settings", "Update store details and contact information"),
            Triple("account", "Account", "Manage your current sign-in")
        ).forEach { (route, title, detail) ->
            item {
                Panel(onClick = { navigate(route) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(detail, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Icon(Icons.Outlined.ArrowForward, null, tint = Indigo)
                    }
                }
            }
        }
    }
}

@Composable
internal fun AccountScreen(session: MerchantSession, busy: Boolean, signOut: () -> Unit) {
    Page {
        item { ScreenHeading("Your account", session.role.label + " access") }
        item {
            Panel {
                Text(session.name.ifBlank { session.email }, style = MaterialTheme.typography.titleLarge)
                Text(session.email)
                OutlinedButton(onClick = signOut, enabled = !busy) { Text("Sign out") }
            }
        }
    }
}
