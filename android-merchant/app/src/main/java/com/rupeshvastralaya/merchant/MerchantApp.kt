package com.rupeshvastralaya.merchant

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.List
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController

internal val Indigo = Color(0xFF26234F)
internal val Ivory = Color(0xFFF9F7F1)
internal val Saffron = Color(0xFFB05A2B)
internal val SoftSaffron = Color(0xFFF7E6D6)
internal val Ink = Color(0xFF25243A)
internal val Evergreen = Color(0xFF276552)

@Composable
fun RupeshTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Indigo, onPrimary = Color.White, primaryContainer = Color(0xFFE6E2FA),
            onPrimaryContainer = Indigo, secondary = Saffron, secondaryContainer = SoftSaffron,
            onSecondaryContainer = Color(0xFF70351C), tertiary = Evergreen,
            surface = Ivory, surfaceContainer = Color(0xFFF2EEE6), surfaceContainerLow = Color(0xFFFFFDF8),
            onSurface = Ink, onSurfaceVariant = Color(0xFF565365),
            outline = Color(0xFF777287), outlineVariant = Color(0xFFE1DCD2)
        ),
        content = content
    )
}

@Composable
fun MerchantApp(model: MerchantViewModel) {
    val state by model.ui.collectAsStateWithLifecycle()
    val snack = remember { SnackbarHostState() }
    LaunchedEffect(state.notice) {
        state.notice?.let { message ->
            snack.showSnackbar(message)
            model.dismissNotice()
        }
    }
    val session = state.session
    when {
        state.starting -> Scaffold(snackbarHost = { SnackbarHost(snack) }) { padding ->
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        }
        session == null -> SignInScreen(state, model, snack)
        else -> key(session.role, session.email) { WorkspaceShell(state, session, model, snack) }
    }
}

@Composable
private fun SignInScreen(state: MerchantUi, model: MerchantViewModel, snack: SnackbarHostState) {
    val context = LocalActivity.current ?: LocalContext.current
    Scaffold(snackbarHost = { SnackbarHost(snack) }) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
            val wide = maxWidth >= 760.dp
            Column(
                Modifier.widthIn(max = if (wide) 630.dp else 520.dp).fillMaxWidth()
                    .verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(19.dp)
            ) {
                Surface(color = Indigo, shape = RoundedCornerShape(30.dp)) {
                    Column(Modifier.fillMaxWidth().padding(25.dp), verticalArrangement = Arrangement.spacedBy(13.dp)) {
                        Surface(color = Color.White.copy(alpha = 0.13f), shape = RoundedCornerShape(15.dp)) {
                            Icon(Icons.Outlined.Home, null, Modifier.padding(11.dp).size(24.dp), tint = Color(0xFFFFC79B))
                        }
                        Text("Rupesh Merchant", color = Color.White, fontFamily = FontFamily.Serif,
                            style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.SemiBold)
                        Text("Manage your store or approve merchants.", color = Color(0xFFE9E3FA),
                            style = MaterialTheme.typography.bodyLarge)
                    }
                }
                Text("Choose your role", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    RoleCard(PortalRole.Merchant, "Manage a store", Icons.Outlined.Home, state, Modifier.weight(1f), model::selectRole)
                    RoleCard(PortalRole.Admin, "Approve access", Icons.Outlined.CheckCircle, state, Modifier.weight(1f), model::selectRole)
                }
                Button(
                    onClick = { model.signIn(context) }, enabled = !state.busy,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp), shape = RoundedCornerShape(15.dp)
                ) {
                    if (state.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    else Text("Continue with Google", fontWeight = FontWeight.SemiBold)
                }
                state.error?.let { ErrorMessage(it, model::dismissError) }
                if (state.requestAvailable && state.selected == PortalRole.Merchant) {
                    OutlinedButton(onClick = model::requestAccess, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
                        Text("Request merchant access")
                    }
                }
            }
        }
    }
}

@Composable
private fun RoleCard(
    role: PortalRole, subtitle: String, icon: ImageVector, state: MerchantUi,
    modifier: Modifier, select: (PortalRole) -> Unit
) {
    val selected = state.selected == role
    Surface(
        onClick = { select(role) }, enabled = !state.busy, modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, if (selected) Indigo else MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(Modifier.padding(13.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(icon, null, tint = Indigo)
            Text(role.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

private data class Destination(val route: String, val label: String, val icon: ImageVector)
private val merchantTabs = listOf(
    Destination("overview", "Overview", Icons.Outlined.Home),
    Destination("inventory", "Inventory", Icons.Outlined.List),
    Destination("orders", "Orders", Icons.Outlined.ShoppingCart),
    Destination("more", "More", Icons.Outlined.MoreVert)
)
private val adminTabs = listOf(
    Destination("approvals", "Approvals", Icons.Outlined.Check),
    Destination("directory", "Merchants", Icons.Outlined.Home)
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WorkspaceShell(state: MerchantUi, session: MerchantSession, model: MerchantViewModel, snack: SnackbarHostState) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    val admin = session.role == PortalRole.Admin
    val tabs = if (admin) adminTabs else merchantTabs
    val top = route == null || tabs.any { it.route == route }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { model.refresh() }
    val title = if (top || route == null) "Rupesh Merchant" else when (route) {
        "product/{id}" -> if (entry?.arguments?.getString("id") == "new") "Add product" else "Edit product"
        "order/{id}" -> "Order details"
        "customers" -> "Customers"
        "reports" -> "Sales reports"
        "settings" -> "Store settings"
        "invite/{company}" -> "Add merchant Gmail"
        "new-company" -> "Add company"
        "account" -> "Account"
        else -> "Rupesh Merchant"
    }
    fun select(destination: Destination) {
        nav.navigate(destination.route) {
            popUpTo(nav.graph.findStartDestination().id) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val wide = maxWidth >= 760.dp
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Column {
                            Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            if (top) Text(if (admin) "Admin workspace" else state.workspace.settings.storeName.ifBlank { "Merchant workspace" },
                                style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    },
                    navigationIcon = {
                        if (top || route == null) {
                            Surface(Modifier.padding(start = 16.dp, end = 10.dp), shape = RoundedCornerShape(11.dp), color = SoftSaffron) {
                                Icon(if (admin) Icons.Outlined.CheckCircle else Icons.Outlined.Home, null, Modifier.padding(7.dp).size(20.dp), tint = Indigo)
                            }
                        } else {
                            IconButton(onClick = { nav.popBackStack() }) {
                                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Go back")
                            }
                        }
                    },
                    actions = {
                        if (admin && top) IconButton(onClick = { nav.navigate("account") }) {
                            Icon(Icons.Outlined.MoreVert, "Account")
                        }
                        if (top) IconButton(onClick = model::refresh, enabled = !state.busy) {
                            Icon(Icons.Outlined.Refresh, "Refresh")
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Ivory)
                )
            },
            bottomBar = {
                if (!wide && top) NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
                    tabs.forEach { tab ->
                        NavigationBarItem(
                            selected = route == tab.route, enabled = !state.busy,
                            onClick = { select(tab) }, icon = { Icon(tab.icon, null) }, label = { Text(tab.label) }
                        )
                    }
                }
            },
            snackbarHost = { SnackbarHost(snack) }
        ) { padding ->
            Row(Modifier.padding(padding).fillMaxSize()) {
                if (wide) NavigationRail(containerColor = Ivory, modifier = Modifier.width(94.dp)) {
                    tabs.forEach { tab ->
                        NavigationRailItem(selected = route == tab.route, enabled = !state.busy,
                            onClick = { select(tab) }, icon = { Icon(tab.icon, null) }, label = { Text(tab.label) })
                    }
                }
                Column(Modifier.weight(1f).fillMaxHeight()) {
                    if (state.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                    state.error?.let { ErrorMessage(it, model::dismissError, Modifier.padding(horizontal = 18.dp, vertical = 6.dp)) }
                    if (!state.loaded && top) {
                        if (state.busy) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                        else EmptyState("Workspace unavailable", "Check your connection and try again.", Modifier.padding(18.dp), "Retry", model::refresh)
                    } else {
                        NavHost(
                            navController = nav, startDestination = if (admin) "approvals" else "overview",
                            modifier = Modifier.fillMaxSize()
                        ) {
                            if (admin) {
                                composable("approvals") {
                                    AdminBoard(state, model, true, {}, { nav.navigate("new-company") }) { nav.navigate("invite/default") }
                                }
                                composable("directory") {
                                    AdminBoard(state, model, false, { nav.navigate("suspended/" + it.id) },
                                        { nav.navigate("new-company") }) { nav.navigate("invite/default") }
                                }
                                composable("suspended/{id}") { entry ->
                                    val id = entry.arguments?.getString("id").orEmpty()
                                    val merchant = state.merchants.find { it.id == id && it.status == "suspended" }
                                    if (merchant != null) {
                                        LaunchedEffect(id) { model.loadSuspendedOrders(id) }
                                        SuspendedOrderScreen(merchant, state.suspendedOrders, state.busy) { orderId, action, reason ->
                                            model.resolveSuspendedOrder(id, orderId, action, reason)
                                        }
                                    }
                                }
                                composable("new-company") {
                                    AddCompanyForm(state.busy) { name ->
                                        model.createCompany(name) { company ->
                                            nav.popBackStack()
                                            nav.navigate("invite/" + company.id) { launchSingleTop = true }
                                        }
                                    }
                                }
                                composable("invite/{company}") { entry ->
                                    ApproveForm(state, entry.arguments?.getString("company").orEmpty(), { nav.navigate("new-company") }) { email, companyId ->
                                        model.approve("", email, companyId) { nav.popBackStack() }
                                    }
                                }
                            } else {
                                composable("overview") {
                                    OverviewScreen(state.workspace, { nav.navigate("product/new") },
                                        { select(merchantTabs[1]) }, { nav.navigate("order/" + it.id) })
                                }
                                composable("inventory") {
                                    InventoryScreen(state.workspace.products, state.busy, model::adjustStock,
                                        { nav.navigate("product/" + it.id) }, { nav.navigate("product/new") })
                                }
                                composable("product/{id}") { item ->
                                    val id = item.arguments?.getString("id")
                                    val product = if (id == "new") Product() else state.workspace.products.firstOrNull { it.id == id }
                                    if (product == null) EmptyState("Product unavailable", "This product may have been archived.", Modifier.padding(18.dp))
                                    else ProductForm(product, state.busy, { draft, expectedStock ->
                                        model.saveProduct(draft, expectedStock) { nav.popBackStack() }
                                    }, { model.archiveProduct(product) { nav.popBackStack() } })
                                }
                                composable("orders") {
                                    OrdersScreen(state.workspace.orders) { nav.navigate("order/" + it.id) }
                                }
                                composable("order/{id}") { item ->
                                    val order = state.workspace.orders.firstOrNull { it.id == item.arguments?.getString("id") }
                                    if (order == null) EmptyState("Order unavailable", "Refresh your workspace and try again.", Modifier.padding(18.dp))
                                    else OrderDetail(order, state.workspace.settings, state.busy, model::changeOrderStatus)
                                }
                                composable("more") { MoreScreen(session) { nav.navigate(it) } }
                                composable("customers") { CustomersScreen(state.workspace.customers) }
                                composable("reports") { ReportsScreen(state.workspace.orders, model::notify) }
                                composable("settings") { StoreSettingsForm(state.workspace.settings, state.busy) {
                                    model.saveSettings(it) { nav.popBackStack() }
                                } }
                            }
                            composable("account") { AccountScreen(session, state.busy, model::signOut) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ErrorMessage(message: String, dismiss: () -> Unit, modifier: Modifier = Modifier) {
    Surface(modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.errorContainer, shape = RoundedCornerShape(14.dp)) {
        Row(Modifier.padding(start = 14.dp, top = 6.dp, bottom = 6.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(message, Modifier.weight(1f), color = MaterialTheme.colorScheme.onErrorContainer, style = MaterialTheme.typography.bodyMedium)
            TextButton(onClick = dismiss) { Text("Dismiss", color = MaterialTheme.colorScheme.onErrorContainer) }
        }
    }
}

@Composable
internal fun EmptyState(title: String, message: String, modifier: Modifier = Modifier, action: String? = null, onAction: () -> Unit = {}) {
    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Column(Modifier.padding(19.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(message, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (action != null) TextButton(onClick = onAction) { Text(action) }
        }
    }
}

@Composable
internal fun AddAction(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(onClick = onClick, enabled = enabled, modifier = modifier.heightIn(min = 46.dp), shape = RoundedCornerShape(12.dp)) {
        Icon(Icons.Outlined.Add, null, Modifier.size(18.dp))
        Spacer(Modifier.width(7.dp))
        Text(label)
    }
}
