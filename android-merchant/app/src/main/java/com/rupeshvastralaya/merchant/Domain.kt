package com.rupeshvastralaya.merchant

import java.text.NumberFormat
import java.util.Locale

enum class PortalRole(val serverValue: String, val label: String) {
    Merchant("merchant", "Merchant"),
    Admin("platform-admin", "Admin");

    companion object {
        fun from(value: String?) = entries.firstOrNull { it.serverValue == value }
    }
}

data class MerchantSession(val role: PortalRole, val name: String, val email: String)

data class MerchantRecord(val id: String, val name: String, val email: String, val status: String, val companyId: String = "")
data class MerchantCompany(val id: String, val name: String, val limit: Int)

data class ProductColor(val name: String, val hex: String)

data class StockRow(val id: String, val size: String = "", val color: String = "", val label: String = "", val available: Int = 0)
data class Inventory(val kind: String, val rows: List<StockRow>, val minimum: Int = 0, val step: Int = 0)

data class Product(
    val id: String = "",
    val name: String = "",
    val category: String = "Ladies Wear",
    val subcategory: String = "",
    val description: String = "",
    val fabric: String = "",
    val occasion: String = "",
    val careInstructions: String = "",
    val price: Double = 0.0,
    val originalPrice: Double = 0.0,
    val stock: Int = 0,
    val sizes: List<String> = emptyList(),
    val colors: List<ProductColor> = emptyList(),
    val images: List<String> = emptyList(),
    val trending: Boolean = false,
    val newArrival: Boolean = false,
    val deal: Boolean = false,
    val inventory: Inventory? = null,
    val publication: String = "published",
    val revision: Int = 0
)

data class OrderLine(val name: String, val quantity: Int, val price: Double, val variant: String,
    val cutLengthCm: Int? = null, val lineTotalPaise: Int? = null, val rollLabel: String = "") {
    val amount get() = lineTotalPaise?.div(100.0) ?: price * quantity
    val measure get() = cutLengthCm?.let { metres(it) } ?: quantity.toString() + " pcs"
}

data class MerchantOrder(
    val id: String,
    val number: String,
    val date: String,
    val customer: String,
    val email: String,
    val phone: String,
    val address: String,
    val total: Double,
    val discount: Double,
    val payment: String,
    val paymentStatus: String,
    val status: String,
    val items: List<OrderLine>,
    val cutState: String = "",
    val shopName: String = ""
)

data class MerchantCustomer(
    val name: String,
    val phone: String,
    val email: String,
    val address: String,
    val orders: Int,
    val spent: Double
)

data class StoreSettings(
    val storeName: String = "",
    val email: String = "",
    val mobile: String = "",
    val gstNumber: String = "",
    val address: String = "",
    val city: String = "",
    val state: String = "",
    val pincode: String = "",
    val deliveryPincodes: List<String> = emptyList()
)

data class Workspace(
    val products: List<Product> = emptyList(),
    val orders: List<MerchantOrder> = emptyList(),
    val customers: List<MerchantCustomer> = emptyList(),
    val settings: StoreSettings = StoreSettings()
)

val productCategories = listOf("Ladies Wear", "Gents Wear", "Kids Wear")
val orderStatuses = listOf("Order Placed", "Pending", "Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled")

fun metres(centimetres: Int): String =
    NumberFormat.getNumberInstance(Locale.forLanguageTag("en-IN")).apply { maximumFractionDigits = 2 }
        .format(centimetres / 100.0) + " m"

fun MerchantOrder.availableActions(): List<String> = when {
    status in listOf("Cancelled", "Delivered") -> emptyList()
    status in listOf("Shipped", "Out for Delivery") -> listOf("Out for Delivery", "Delivered").filter { it != status }
    cutState == "reserved" -> listOf("Start cutting", "Cancelled")
    cutState == "cutting" -> listOf("Confirm cut", "Confirm uncut")
    status == "Packed" -> listOf("Shipped", "Out for Delivery", "Cancelled")
    else -> listOf("Processing", "Packed", "Shipped", "Out for Delivery", "Cancelled").filter { it != status }
}

fun money(value: Double): String =
    NumberFormat.getCurrencyInstance(Locale.forLanguageTag("en-IN")).apply {
        minimumFractionDigits = 0
        maximumFractionDigits = 2
    }.format(value)

fun List<MerchantOrder>.toCsv(): String {
    fun cell(value: String): String {
        val neutral = if (value.firstOrNull() in listOf('=', '+', '-', '@', '\r', '\n', '\t')) "'" + value else value
        return "\"" + neutral.replace("\"", "\"\"") + "\""
    }
    val header = "Order,Date,Customer,Email,Phone,Total (INR),Payment,Status"
    return (listOf(header) + map { order ->
        listOf(order.number, order.date, order.customer, order.email, order.phone, order.total.toString(), order.payment, order.status)
            .joinToString(",") { cell(it) }
    }).joinToString("\r\n", postfix = "\r\n")
}
