package com.rupeshvastralaya.merchant

import android.content.Context
import android.net.Uri
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ApiFailure(val status: Int, val code: String, message: String) : Exception(message)

interface MerchantGateway {
    suspend fun restore(): MerchantSession?
    suspend fun signIn(context: Context, role: PortalRole): MerchantSession
    suspend fun requestAccess(): MerchantRecord
    suspend fun signOut()
    suspend fun merchants(): List<MerchantRecord>
    suspend fun companies(): List<MerchantCompany>
    suspend fun createCompany(name: String): MerchantCompany
    suspend fun approve(name: String, email: String, companyId: String): MerchantRecord
    suspend fun merchantAccess(id: String, suspended: Boolean): MerchantRecord
    suspend fun suspendedOrders(id: String): List<MerchantOrder> = emptyList()
    suspend fun resolveSuspendedOrder(merchantId: String, orderId: String, action: String, reason: String): MerchantOrder =
        throw ApiFailure(501, "", "Order resolution is unavailable.")
    suspend fun workspace(): Workspace
    suspend fun saveProduct(product: Product, expectedStock: Int?): Product
    suspend fun adjustStock(id: String, delta: Int): Product
    suspend fun archiveProduct(id: String)
    suspend fun changeOrderStatus(id: String, status: String): MerchantOrder
    suspend fun saveSettings(settings: StoreSettings): StoreSettings
}

class FirebaseMerchantGateway(context: Context) : MerchantGateway {
    private val application = context.applicationContext
    private val firebase = FirebaseAuth.getInstance()
    private val credentials = CredentialManager.create(application)
    private val preferences = application.getSharedPreferences("merchant_portal", Context.MODE_PRIVATE)
    private var supportsMarketplaceInventory = false
    private val client = OkHttpClient.Builder()
        .followRedirects(false)
        .callTimeout(24, TimeUnit.SECONDS)
        .build()

    override suspend fun restore(): MerchantSession? {
        if (firebase.currentUser == null || lastRole() == null) return null
        return loadSession(connect = false)
    }

    override suspend fun signIn(context: Context, role: PortalRole): MerchantSession {
        val option = GetSignInWithGoogleOption.Builder(application.getString(R.string.default_web_client_id)).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val credential = credentials.getCredential(context, request).credential
        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            throw ApiFailure(401, "", "Google did not return a sign-in credential.")
        }
        val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
        firebase.signInWithCredential(GoogleAuthProvider.getCredential(token, null)).await()
        preferences.edit().putString("role", role.serverValue).apply()
        return loadSession(connect = true)
    }

    private fun lastRole() = PortalRole.from(preferences.getString("role", null))

    private suspend fun loadSession(connect: Boolean): MerchantSession {
        val result = call("/api/native/session", if (connect) "POST" else "GET")
        val user = result.getJSONObject("user")
        val role = when (result.getString("role")) {
            "platform-admin" -> PortalRole.Admin
            "admin" -> PortalRole.Merchant
            else -> throw ApiFailure(403, "", "This account does not have access to Rupesh Merchant.")
        }
        return MerchantSession(role, user.optString("name"), user.getString("email"))
    }

    override suspend fun requestAccess() =
        call("/api/native/merchant-request", "POST").getJSONObject("merchant").merchant()

    override suspend fun signOut() {
        firebase.signOut()
        preferences.edit().remove("role").apply()
        try {
            credentials.clearCredentialState(ClearCredentialStateRequest())
        } catch (error: androidx.credentials.exceptions.ClearCredentialException) {
            // The Firebase session is already cleared if the credential provider is unavailable.
        }
    }

    override suspend fun merchants() =
        call("/api/platform/merchants").objects("merchants") { merchant() }

    override suspend fun companies() =
        call("/api/platform/companies").objects("companies") { company() }

    override suspend fun createCompany(name: String) =
        call("/api/platform/companies", "POST", json("name" to name)).getJSONObject("company").company()

    override suspend fun approve(name: String, email: String, companyId: String) = call(
        "/api/platform/merchants", "POST", json("name" to name, "email" to email, "companyId" to companyId)
    ).getJSONObject("merchant").merchant()

    override suspend fun merchantAccess(id: String, suspended: Boolean) = call(
        "/api/platform/merchants/" + Uri.encode(id) + "/access", "PATCH", json("suspended" to suspended)
    ).getJSONObject("merchant").merchant()

    override suspend fun suspendedOrders(id: String) =
        call("/api/platform/merchants/" + Uri.encode(id) + "/orders").objects("orders") { order() }

    override suspend fun resolveSuspendedOrder(merchantId: String, orderId: String, action: String, reason: String) = call(
        "/api/platform/merchants/" + Uri.encode(merchantId) + "/orders/" + Uri.encode(orderId),
        "PATCH", json("status" to action, "reason" to reason)
    ).getJSONObject("order").order()

    override suspend fun workspace() = coroutineScope {
        val inventory = async { call("/api/merchant/workspace") }
        val orders = async { call("/api/orders").objects("orders") { order() } }
        val customers = async { call("/api/admin/customers").objects("customers") { customer() } }
        val store = inventory.await()
        supportsMarketplaceInventory = store.optInt("inventoryVersion") >= 1
        Workspace(store.objects("products") { product() }, orders.await(), customers.await(), store.getJSONObject("settings").settings())
    }

    override suspend fun saveProduct(product: Product, expectedStock: Int?): Product {
        if (!supportsMarketplaceInventory) throw ApiFailure(409, "INVENTORY_UPGRADE_REQUIRED", "This build needs the marketplace backend before it can save inventory.")
        val payload = json(
            "name" to product.name, "category" to product.category, "subcategory" to product.subcategory,
            "description" to product.description, "fabric" to product.fabric, "occasion" to product.occasion,
            "careInstructions" to product.careInstructions, "price" to product.price,
            "originalPrice" to product.originalPrice, "sizes" to JSONArray(product.sizes),
            "colors" to JSONArray(product.colors.map { json("name" to it.name, "hex" to it.hex) }),
            "images" to JSONArray(product.images), "isTrending" to product.trending,
            "isNewArrival" to product.newArrival, "isDealOfTheDay" to product.deal
        )
        payload.put("publication", product.publication)
        if (product.id.isNotBlank()) payload.put("expectedRevision", product.revision)
        product.inventory?.let { inventory ->
            val rows = inventory.rows.map { row ->
                if (inventory.kind == "fabric") json("id" to row.id, "color" to row.color,
                    "label" to row.label, "availableCm" to row.available)
                else json("id" to row.id, "size" to row.size, "color" to row.color, "available" to row.available)
            }
            payload.put("inventory", if (inventory.kind == "fabric") json("kind" to "fabric",
                "minCutCm" to inventory.minimum, "stepCm" to inventory.step, "rolls" to JSONArray(rows))
            else json("kind" to "variants", "variants" to JSONArray(rows)))
        }
        if (product.inventory == null && (expectedStock == null || product.stock != expectedStock)) {
            payload.put("stockCount", product.stock)
            if (expectedStock != null) payload.put("expectedStockCount", expectedStock)
        }
        val route = "/api/merchant/products"
        return if (product.id.isBlank()) call(route, "POST", payload).getJSONObject("product").product()
        else call(route + "/" + Uri.encode(product.id), "PATCH", payload).getJSONObject("product").product()
    }

    override suspend fun adjustStock(id: String, delta: Int) = call(
        "/api/merchant/products/" + Uri.encode(id), "PATCH", json("stockDelta" to delta)
    ).getJSONObject("product").product()

    override suspend fun archiveProduct(id: String) {
        call("/api/merchant/products/" + Uri.encode(id), "DELETE")
    }

    override suspend fun changeOrderStatus(id: String, status: String) = call(
        "/api/admin/orders/" + Uri.encode(id) + "/status", "PATCH", json("status" to status)
    ).getJSONObject("order").order()

    override suspend fun saveSettings(settings: StoreSettings) = call("/api/merchant/settings", "PATCH", json(
        "storeName" to settings.storeName, "email" to settings.email, "mobile" to settings.mobile,
        "gstNumber" to settings.gstNumber, "address" to settings.address, "city" to settings.city,
        "state" to settings.state, "pincode" to settings.pincode, "deliveryPincodes" to JSONArray(settings.deliveryPincodes)
    )).getJSONObject("settings").settings()

    private suspend fun call(path: String, method: String = "GET", payload: JSONObject? = null): JSONObject {
        val role = lastRole() ?: throw ApiFailure(401, "NATIVE_SIGN_IN_REQUIRED", "Choose a role and sign in.")
        val user = firebase.currentUser ?: throw ApiFailure(401, "NATIVE_SIGN_IN_REQUIRED", "Sign in to continue.")
        val token = user.getIdToken(false).await().token
            ?: throw ApiFailure(401, "NATIVE_SIGN_IN_REQUIRED", "Sign in to continue.")
        return withContext(Dispatchers.IO) {
            val body = (payload ?: JSONObject()).toString().toRequestBody("application/json".toMediaType())
            val request = Request.Builder().url(Origin + path)
                .header("Authorization", "Bearer " + token)
                .header("X-Rupesh-Native-Role", role.serverValue)
                .header("Accept", "application/json")
                .method(method, if (method == "GET" || method == "DELETE") null else body)
                .build()
            client.newCall(request).execute().use { response ->
                val result = runCatching { JSONObject(response.body?.string().orEmpty()) }.getOrNull()
                if (!response.isSuccessful) {
                    throw ApiFailure(response.code, result?.optString("code").orEmpty(),
                        result?.optString("error")?.takeIf(String::isNotBlank) ?: "The store could not complete the request.")
                }
                result ?: throw ApiFailure(502, "", "The store returned an unexpected response.")
            }
        }
    }

    companion object {
        const val Origin = "https://shop-1035899303170.asia-south2.run.app"
    }
}

private fun json(vararg fields: Pair<String, Any>) = JSONObject().apply {
    fields.forEach { (key, value) -> put(key, value) }
}
private fun <T> JSONObject.objects(key: String, parse: JSONObject.() -> T): List<T> {
    val values = optJSONArray(key) ?: return emptyList()
    return (0 until values.length()).mapNotNull { values.optJSONObject(it)?.parse() }
}
private fun JSONObject.strings(key: String): List<String> {
    val values = optJSONArray(key) ?: return emptyList()
    return (0 until values.length()).map { values.optString(it) }.filter(String::isNotBlank)
}
private fun JSONObject.merchant() = MerchantRecord(
    getString("id"), optString("name"), optString("email"), optString("status"), optString("companyId")
)
private fun JSONObject.company() = MerchantCompany(getString("id"), getString("name"), getInt("limit"))
private fun JSONObject.product() = Product(
    id = getString("id"), name = optString("name"), category = optString("category"),
    subcategory = optString("subcategory"), description = optString("description"), fabric = optString("fabric"),
    occasion = optString("occasion"), careInstructions = optString("careInstructions"),
    price = optDouble("price", 0.0), originalPrice = optDouble("originalPrice", 0.0), stock = optInt("stockCount"),
    sizes = strings("sizes"), colors = objects("colors") { ProductColor(optString("name"), optString("hex")) },
    images = strings("images"), trending = optBoolean("isTrending"), newArrival = optBoolean("isNewArrival"), deal = optBoolean("isDealOfTheDay"),
    publication = optString("publication", "draft"), revision = optInt("stockRevision"),
    inventory = optJSONObject("inventory")?.inventory()
)
private fun JSONObject.inventory(): Inventory? = when (optString("kind")) {
    "variants" -> Inventory("variants", objects("variants") {
        StockRow(optString("id"), size = optString("size"), color = optString("color"), available = optInt("available"))
    })
    "fabric" -> Inventory("fabric", objects("rolls") {
        StockRow(optString("id"), color = optString("color"), label = optString("label"), available = optInt("availableCm"))
    }, optInt("minCutCm"), optInt("stepCm"))
    else -> null
}

private fun JSONObject.order(): MerchantOrder {
    val shipping = optJSONObject("shippingAddress")
    return MerchantOrder(
        getString("id"), optString("orderNumber"), optString("date"), optString("customerName"),
        optString("customerEmail"), optString("customerPhone"),
        listOf("street", "landmark", "city", "state", "pincode").joinAddress(shipping),
        optDouble("totalAmount", 0.0), optDouble("discountAmount", 0.0), optString("paymentMethod"),
        optString("paymentStatus"), optString("orderStatus"),
        objects("items") {
            OrderLine(optString("productName", optString("name", "Product")), optInt("quantity"),
                optDouble("price", 0.0), listOf("selectedSize", "selectedColor").joinAddress(this),
                optInt("cutLengthCm").takeIf { it > 0 }, optInt("lineTotalPaise", -1).takeIf { it >= 0 }, optString("rollLabel"))
        }, cutState = if (isNull("cutState")) "" else optString("cutState"),
        shopName = optJSONObject("receipt")?.optString("storeName").orEmpty()
    )
}
private fun List<String>.joinAddress(source: JSONObject?) =
    map { source?.optString(it).orEmpty() }.filter(String::isNotBlank).joinToString(", ")
private fun JSONObject.customer() = MerchantCustomer(
    optString("name"), optString("phone"), optString("email"), listOf("street", "landmark", "city", "state", "pincode").joinAddress(this),
    optInt("totalOrders"), optDouble("totalSpent", 0.0)
)
private fun JSONObject.settings() = StoreSettings(
    optString("storeName"), optString("email"), optString("mobile"), optString("gstNumber"),
    optString("address"), optString("city"), optString("state"), optString("pincode"), strings("deliveryPincodes")
)
