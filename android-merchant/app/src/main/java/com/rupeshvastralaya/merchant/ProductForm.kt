package com.rupeshvastralaya.merchant

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.listSaver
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
import java.io.ByteArrayOutputStream

private val productColorsSaver = listSaver<List<ProductColor>, String>(
    save = { values -> values.flatMap { listOf(it.name, it.hex) } },
    restore = { values -> values.chunked(2).map { ProductColor(it[0], it[1]) } },
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ProductForm(product: Product, busy: Boolean, save: (Product, Int?) -> Unit, archive: () -> Unit) {
    var inventoryKind by rememberSaveable(product.id) { mutableStateOf(product.inventory?.kind ?: "piece") }
    var inventoryRows by remember(product.id) { mutableStateOf(product.inventory?.rows.orEmpty()) }
    var minCut by rememberSaveable(product.id) { mutableStateOf((product.inventory?.minimum ?: 100).toString()) }
    var increment by rememberSaveable(product.id) { mutableStateOf((product.inventory?.step ?: 25).toString()) }
    var published by rememberSaveable(product.id) { mutableStateOf(product.publication == "published") }
    var name by rememberSaveable(product.id) { mutableStateOf(product.name) }
    var category by rememberSaveable(product.id) { mutableStateOf(product.category) }
    var subcategory by rememberSaveable(product.id) { mutableStateOf(product.subcategory) }
    var description by rememberSaveable(product.id) { mutableStateOf(product.description) }
    var fabric by rememberSaveable(product.id) { mutableStateOf(product.fabric) }
    var occasion by rememberSaveable(product.id) { mutableStateOf(product.occasion) }
    var care by rememberSaveable(product.id) { mutableStateOf(product.careInstructions) }
    var price by rememberSaveable(product.id) { mutableStateOf(product.price.toString().takeIf { product.id.isNotBlank() }.orEmpty()) }
    var original by rememberSaveable(product.id) { mutableStateOf(product.originalPrice.toString().takeIf { product.id.isNotBlank() }.orEmpty()) }
    val startingStock = rememberSaveable(product.id) { product.stock }
    var stock by rememberSaveable(product.id) { mutableStateOf(startingStock.toString()) }
    var sizes by rememberSaveable(product.id) { mutableStateOf(product.sizes.joinToString(", ")) }
    var colors by rememberSaveable(product.id, stateSaver = productColorsSaver) { mutableStateOf(product.colors) }
    val context = LocalContext.current
    val palette = remember(context.assets) { loadProductPalette(context.assets) }
    val lockedRows = remember(product.inventory) { product.inventory?.rows.orEmpty().map { it.id }.toSet() }
    var images by remember(product.id) { mutableStateOf(product.images) }
    var imageLoading by remember { mutableStateOf(false) }
    var trending by rememberSaveable(product.id) { mutableStateOf(product.trending) }
    var newArrival by rememberSaveable(product.id) { mutableStateOf(product.newArrival) }
    var deal by rememberSaveable(product.id) { mutableStateOf(product.deal) }
    var confirmArchive by remember { mutableStateOf(false) }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    val resolver = context.contentResolver
    val scope = rememberCoroutineScope()
    val photo = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null || images.size >= 6) return@rememberLauncherForActivityResult
        scope.launch {
            imageLoading = true
            try {
                val encoded = withContext(Dispatchers.IO) { encodePhoto(resolver, uri) }
                if (images.sumOf(String::length) + encoded.length > 650000) {
                    error = "The combined photos exceed the store’s upload limit. Remove a photo and try again."
                } else images = images + encoded
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                error = "This photo could not be prepared. Choose another image."
            } finally {
                imageLoading = false
            }
        }
    }

    fun saveChanges() {
        val priceValue = price.toDoubleOrNull()
        val originalValue = if (original.isBlank()) priceValue else original.toDoubleOrNull()
        val stockCount = stock.toIntOrNull()
        if (name.isBlank() || priceValue == null || priceValue !in 0.0..1000000.0 ||
            originalValue == null || originalValue !in 0.0..1000000.0 || stockCount == null || stockCount !in 0..1000000
        ) {
            error = "Enter a product name, valid prices, and a whole stock quantity."
            return
        }
        val variants = sizes.split(",").map(String::trim).filter(String::isNotBlank)
        if (variants.size > 30 || variants.any { it.length > 60 }) {
            error = "Enter up to 30 sizes using 60 characters or fewer per size."
            return
        }
        val inventory = when (inventoryKind) {
            "piece" -> null
            "fabric" -> {
                val minimum = minCut.toIntOrNull()
                val step = increment.toIntOrNull()
                if (minimum == null || minimum < 1 || step == null || step < 1 ||
                    inventoryRows.isEmpty() || inventoryRows.any { it.label.isBlank() }) {
                    error = "Enter a minimum cut, sale increment, and at least one labelled roll."
                    return
                }
                Inventory("fabric", inventoryRows, minimum, step)
            }
            else -> {
                if (inventoryRows.isEmpty() || inventoryRows.any { it.size.isBlank() && it.color.isBlank() }) {
                    error = "Enter at least one variant with a size or a colour."
                    return
                }
                Inventory("variants", inventoryRows)
            }
        }
        error = null
        save(product.copy(
            name = name.trim(), category = category, subcategory = subcategory.trim(), description = description.trim(),
            fabric = fabric.trim(), occasion = occasion.trim(), careInstructions = care.trim(), price = priceValue,
            originalPrice = originalValue, stock = stockCount, sizes = variants,
            colors = colors, images = images,
            trending = trending, newArrival = newArrival, deal = deal, inventory = inventory,
            publication = if (published) "published" else "draft"
        ), startingStock.takeIf { product.id.isNotBlank() })
    }

    Page {
        item { ScreenHeading(if (product.id.isEmpty()) "New product" else product.name) }
        item {
            Panel {
                MerchantField("Product name", name) { name = it.take(160) }
                Text("Category", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    productCategories.forEach { value ->
                        FilterChip(selected = category == value, onClick = { category = value }, label = { Text(value) })
                    }
                }
                MerchantField("Subcategory", subcategory) { subcategory = it.take(80) }
                MerchantField("Description", description, lines = 3) { description = it.take(2000) }
                MerchantField("Fabric", fabric) { fabric = it.take(120) }
                MerchantField("Occasion", occasion) { occasion = it.take(120) }
                MerchantField("Care instructions", care, lines = 2) { care = it.take(500) }
            }
        }
        item {
            Panel {
                Text("Price and stock", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("piece" to "Pieces", "variants" to "Variants", "fabric" to "By the metre").forEach { (kind, label) ->
                        FilterChip(selected = inventoryKind == kind, enabled = product.inventory == null,
                            onClick = { if (inventoryKind != kind) inventoryRows = emptyList(); inventoryKind = kind }, label = { Text(label) })
                    }
                }
                MerchantField(if (inventoryKind == "fabric") "Price per metre in ₹" else "Price in ₹", price, keyboard = KeyboardType.Decimal) { price = it.take(14) }
                MerchantField("Original price in ₹", original, keyboard = KeyboardType.Decimal) { original = it.take(14) }
                if (inventoryKind == "piece") {
                    MerchantField("Units in stock", stock, keyboard = KeyboardType.Number) { stock = it.take(7) }
                    MerchantField("Sizes separated by commas", sizes) { sizes = it.take(1800) }
                    Text("Colours", style = MaterialTheme.typography.titleSmall)
                    ProductColorPicker(colors, palette, onChange = { colors = it }, savedOptions = product.colors,
                        multiple = true, enabled = !busy)
                } else {
                    val measured = inventoryKind == "fabric"
                    if (measured) {
                        MerchantField("Minimum cut (cm)", minCut, keyboard = KeyboardType.Number) { minCut = it.filter(Char::isDigit).take(6) }
                        MerchantField("Sale increment (cm)", increment, keyboard = KeyboardType.Number) { increment = it.filter(Char::isDigit).take(6) }
                    }
                    val colorOptions = inventoryRows.map(StockRow::color).filter(String::isNotBlank).distinct()
                        .map { inventoryColor(it, palette, product.colors) }
                    inventoryRows.forEachIndexed { index, row ->
                        fun edit(next: StockRow) { inventoryRows = inventoryRows.mapIndexed { at, current -> if (at == index) next else current } }
                        key(row.id) {
                            Text((if (measured) "Roll " else "Variant ") + (index + 1), fontWeight = FontWeight.SemiBold)
                            if (measured) MerchantField("Roll label", row.label) { edit(row.copy(label = it.take(60))) }
                            else MerchantField("Size", row.size) { edit(row.copy(size = it.take(60))) }
                            Text("Colour", style = MaterialTheme.typography.titleSmall)
                            val selected = row.color.takeIf(String::isNotBlank)
                                ?.let { inventoryColor(it, palette, product.colors) }
                            ProductColorPicker(listOfNotNull(selected), palette,
                                onChange = { edit(row.copy(color = it.firstOrNull()?.name.orEmpty())) },
                                savedOptions = colorOptions, readOnly = row.id in lockedRows, enabled = !busy)
                            MerchantField(if (measured) "Available length (cm)" else "Available units", row.available.toString(),
                                keyboard = KeyboardType.Number) { edit(row.copy(available = it.filter(Char::isDigit).take(6).toIntOrNull() ?: 0)) }
                        }
                    }
                    OutlinedButton(onClick = { inventoryRows = inventoryRows + StockRow(java.util.UUID.randomUUID().toString()) },
                        enabled = inventoryRows.size < 80 && !busy) { Text(if (measured) "Add roll or remnant" else "Add variant") }
                }
                LabelSwitch("Publish in Explorer", published) { published = it }
            }
        }
        item {
            Panel {
                Text("Product photos", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                if (images.isEmpty()) Text("Choose up to six photos.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                images.forEachIndexed { index, image ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        ProductThumb(image, Modifier.size(56.dp))
                        Text("Photo " + (index + 1), Modifier.weight(1f))
                        IconButton(onClick = { images = images.filterIndexed { at, _ -> at != index } }, enabled = !busy && !imageLoading) {
                            Icon(Icons.Outlined.Close, "Remove photo " + (index + 1))
                        }
                    }
                }
                OutlinedButton(onClick = { photo.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    enabled = images.size < 6 && !busy && !imageLoading) {
                    Text(if (imageLoading) "Preparing photo…" else "Add photo")
                }
            }
        }
        item {
            Panel {
                Text("Product labels", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                LabelSwitch("Trending", trending) { trending = it }
                LabelSwitch("New arrival", newArrival) { newArrival = it }
                LabelSwitch("Deal of the day", deal) { deal = it }
            }
        }
        error?.let { message -> item { ErrorMessage(message, { error = null }) } }
        item {
            Button(onClick = ::saveChanges, enabled = !busy && !imageLoading, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                Text("Save product")
            }
        }
        if (product.id.isNotEmpty()) item {
            OutlinedButton(onClick = { confirmArchive = true }, enabled = !busy) { Text("Archive product", color = MaterialTheme.colorScheme.error) }
        }
    }
    if (confirmArchive) AlertDialog(onDismissRequest = { confirmArchive = false }, title = { Text("Archive product?") },
        text = { Text(product.name + " will be removed from your active inventory.") },
        confirmButton = { Button(onClick = { confirmArchive = false; archive() }) { Text("Archive product") } },
        dismissButton = { TextButton(onClick = { confirmArchive = false }) { Text("Cancel") } })
}

@Composable
internal fun MerchantField(
    label: String, value: String, lines: Int = 1, keyboard: KeyboardType = KeyboardType.Text, update: (String) -> Unit
) {
    OutlinedTextField(value, update, Modifier.fillMaxWidth(), singleLine = lines == 1, minLines = lines,
        label = { Text(label) }, keyboardOptions = KeyboardOptions(keyboardType = keyboard))
}

@Composable
private fun LabelSwitch(label: String, enabled: Boolean, update: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(checked = enabled, onCheckedChange = update)
    }
}

private fun encodePhoto(resolver: ContentResolver, uri: Uri): String {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
    val longest = maxOf(options.outWidth, options.outHeight)
    require(longest > 0) { "Unsupported photo." }
    var sample = 1
    while (longest / sample > 1200) sample *= 2
    options.inJustDecodeBounds = false
    options.inSampleSize = sample
    val bitmap = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
        ?: throw IllegalArgumentException("Unsupported photo.")
    try {
        val output = ByteArrayOutputStream()
        for (quality in listOf(84, 70, 56, 42, 28, 16)) {
            output.reset()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)
            if (output.size() in 1..77000) {
                return "data:image/jpeg;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
            }
        }
        throw IllegalArgumentException("Photo is too large.")
    } finally {
        bitmap.recycle()
    }
}
