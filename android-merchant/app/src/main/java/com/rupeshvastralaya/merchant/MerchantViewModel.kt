package com.rupeshvastralaya.merchant

import android.content.Context
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.IOException

data class MerchantUi(
    val starting: Boolean = true,
    val busy: Boolean = false,
    val selected: PortalRole = PortalRole.Merchant,
    val session: MerchantSession? = null,
    val workspace: Workspace = Workspace(),
    val merchants: List<MerchantRecord> = emptyList(),
    val companies: List<MerchantCompany> = emptyList(),
    val suspendedOrders: List<MerchantOrder> = emptyList(),
    val loaded: Boolean = false,
    val requestAvailable: Boolean = false,
    val error: String? = null,
    val notice: String? = null
)

class MerchantViewModel(private val gateway: MerchantGateway) : ViewModel() {
    private val state = MutableStateFlow(MerchantUi())
    val ui = state.asStateFlow()

    init {
        perform {
            try {
                gateway.restore()?.let { connect(it) }
            } finally {
                state.update { it.copy(starting = false) }
            }
        }
    }

    fun selectRole(role: PortalRole) {
        if (ui.value.busy) return
        state.update { it.copy(selected = role, error = null, requestAvailable = false) }
    }

    fun signIn(context: Context) = perform {
        val role = ui.value.selected
        connect(gateway.signIn(context, role))
    }

    fun requestAccess() = perform {
        val record = gateway.requestAccess()
        val message = when (record.status) {
            "pending" -> "Request sent. Sign in again after an Admin approves your account."
            "suspended" -> "Merchant access is suspended. Contact your Admin."
            else -> "Access is approved. Continue with Google to enter your workspace."
        }
        state.update { it.copy(requestAvailable = false, error = null, notice = message) }
    }

    fun signOut() = perform {
        gateway.signOut()
        state.value = MerchantUi(starting = false, selected = ui.value.selected)
    }

    fun refresh() = perform { ui.value.session?.let { load(it.role) } }

    fun createCompany(name: String, completed: (MerchantCompany) -> Unit) = perform {
        val company = gateway.createCompany(name)
        state.update { it.copy(companies = (it.companies + company).sortedBy(MerchantCompany::name)) }
        notify("Company added")
        completed(company)
    }

    fun approve(name: String, email: String, companyId: String, completed: () -> Unit) = perform {
        changeMerchant(gateway.approve(name, email, companyId))
        notify("Gmail approved")
        completed()
    }

    fun changeAccess(record: MerchantRecord, suspended: Boolean) = perform {
        changeMerchant(gateway.merchantAccess(record.id, suspended))
        notify(if (suspended) "Access suspended" else "Access restored")
    }

    fun loadSuspendedOrders(id: String) = perform {
        state.update { it.copy(suspendedOrders = emptyList()) }
        val orders = gateway.suspendedOrders(id)
        state.update { it.copy(suspendedOrders = orders) }
    }

    fun resolveSuspendedOrder(merchantId: String, orderId: String, action: String, reason: String) = perform {
        val updated = gateway.resolveSuspendedOrder(merchantId, orderId, action, reason)
        state.update { current -> current.copy(suspendedOrders = current.suspendedOrders.map {
            if (it.id == updated.id) updated else it
        }.filterNot { it.status in listOf("Cancelled", "Delivered") }) }
        notify("Order updated")
    }

    fun saveProduct(product: Product, previousStock: Int?, completed: () -> Unit) = perform {
        updateProduct(gateway.saveProduct(product, previousStock))
        notify("Product saved")
        completed()
    }

    fun adjustStock(product: Product, delta: Int) = perform {
        updateProduct(gateway.adjustStock(product.id, delta))
        notify("Stock updated")
    }

    fun archiveProduct(product: Product, completed: () -> Unit) = perform {
        gateway.archiveProduct(product.id)
        state.update { current ->
            current.copy(workspace = current.workspace.copy(products = current.workspace.products.filterNot { it.id == product.id }))
        }
        notify("Product archived")
        completed()
    }

    fun changeOrderStatus(order: MerchantOrder, status: String) = perform {
        val updated = gateway.changeOrderStatus(order.id, status)
        state.update { current ->
            current.copy(workspace = current.workspace.copy(orders = current.workspace.orders.map {
                if (it.id == updated.id) updated else it
            }))
        }
        if (status == "Cancelled") load(PortalRole.Merchant)
        notify("Order updated")
    }

    fun saveSettings(settings: StoreSettings, completed: () -> Unit) = perform {
        val updated = gateway.saveSettings(settings)
        state.update { it.copy(workspace = it.workspace.copy(settings = updated)) }
        notify("Store settings saved")
        completed()
    }

    fun dismissError() = state.update { it.copy(error = null) }
    fun dismissNotice() = state.update { it.copy(notice = null) }
    fun notify(message: String) = state.update { it.copy(notice = message) }

    private suspend fun connect(session: MerchantSession) {
        state.update { it.copy(session = session, selected = session.role, requestAvailable = false) }
        load(session.role)
    }

    private suspend fun load(role: PortalRole) {
        when (role) {
            PortalRole.Admin -> coroutineScope {
                val directory = async { gateway.merchants() }
                val companyList = async { gateway.companies() }
                val records = directory.await()
                val companies = companyList.await()
                state.update { it.copy(merchants = records, companies = companies, loaded = true) }
            }
            PortalRole.Merchant -> {
                val workspace = gateway.workspace()
                state.update { it.copy(workspace = workspace, loaded = true) }
            }
        }
    }

    private fun changeMerchant(merchant: MerchantRecord) {
        state.update { it.copy(merchants = (it.merchants.filterNot { row -> row.id == merchant.id } + merchant).sortedBy(MerchantRecord::name)) }
    }

    private fun updateProduct(product: Product) {
        state.update { current ->
            val products = current.workspace.products
            val updated = if (products.any { it.id == product.id }) {
                products.map { if (it.id == product.id) product else it }
            } else listOf(product) + products
            current.copy(workspace = current.workspace.copy(products = updated))
        }
    }

    private fun perform(action: suspend () -> Unit) {
        if (ui.value.busy) return
        state.update { it.copy(busy = true, error = null, notice = null) }
        viewModelScope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: GetCredentialCancellationException) {
                // Dismissing the Google sheet returns to the role picker.
            } catch (failure: Exception) {
                showFailure(failure)
            } finally {
                state.update { it.copy(busy = false) }
            }
        }
    }

    private fun showFailure(failure: Exception) {
        val api = failure as? ApiFailure
        val message = when (failure) {
            is ApiFailure -> failure.message
            is NoCredentialException -> "No Google account is available. Add one in Android settings and try again."
            is IOException -> "The store could not be reached. Check your connection and retry."
            else -> "Rupesh Merchant could not complete that action. Try again."
        }
        state.update { current ->
            val accessLost = current.session != null && (api?.status == 401 || api?.status == 403)
            val result = if (accessLost) MerchantUi(starting = false, busy = true, selected = current.selected) else current
            result.copy(error = message, requestAvailable = api?.code == "MERCHANT_APPROVAL_REQUIRED")
        }
    }
}
