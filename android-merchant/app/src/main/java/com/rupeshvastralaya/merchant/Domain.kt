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

data class MerchantRecord(val id: String, val name: String, val email: String, val status: String)

data class ProductColor(val name: String, val hex: String)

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
    val deal: Boolean = false
)

data class OrderLine(val name: String, val quantity: Int, val price: Double, val variant: String)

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
    val items: List<OrderLine>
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
    val pincode: String = ""
)

data class Workspace(
    val products: List<Product> = emptyList(),
    val orders: List<MerchantOrder> = emptyList(),
    val customers: List<MerchantCustomer> = emptyList(),
    val settings: StoreSettings = StoreSettings()
)

val productCategories = listOf("Ladies Wear", "Gents Wear", "Kids Wear")
val orderStatuses = listOf("Order Placed", "Pending", "Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled")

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
