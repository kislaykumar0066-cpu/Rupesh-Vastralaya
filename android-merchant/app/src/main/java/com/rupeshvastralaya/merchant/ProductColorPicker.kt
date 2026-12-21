package com.rupeshvastralaya.merchant

import android.content.res.AssetManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import org.json.JSONArray

private const val maxProductColors = 20
private const val fallbackHex = "#46608c"

internal fun loadProductPalette(assets: AssetManager): List<ProductColor> {
    val entries = JSONArray(assets.open("product-colors.json").bufferedReader().use { it.readText() })
    return List(entries.length()) { index ->
        val entry = entries.getJSONObject(index)
        ProductColor(entry.getString("name"), entry.getString("hex"))
    }
}

internal fun inventoryColor(name: String, palette: List<ProductColor>, savedColors: List<ProductColor>): ProductColor {
    val swatch = palette.firstOrNull { it.name.equals(name.trim(), ignoreCase = true) }
        ?: savedColors.firstOrNull { it.name == name }
    return ProductColor(name, swatch?.hex ?: fallbackHex)
}

@Composable
private fun ColorSwatch(hex: String) {
    val shade = runCatching { Color(android.graphics.Color.parseColor(hex)) }
        .getOrDefault(Color(0xff46608c))
    Box(Modifier.size(16.dp).background(shade, CircleShape)
        .border(1.dp, MaterialTheme.colorScheme.outline, CircleShape))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ProductColorPicker(
    colors: List<ProductColor>,
    palette: List<ProductColor>,
    onChange: (List<ProductColor>) -> Unit,
    savedOptions: List<ProductColor> = emptyList(),
    multiple: Boolean = false,
    readOnly: Boolean = false,
    enabled: Boolean = true,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    if (readOnly) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val color = colors.firstOrNull()
            if (color != null) ColorSwatch(color.hex)
            Text(color?.name ?: "No colour", style = MaterialTheme.typography.bodyMedium)
        }
        return
    }

    OutlinedButton(onClick = { open = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
        if (colors.isEmpty()) {
            Text(if (multiple) "Choose colours" else "Choose colour")
        } else {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                colors.forEach { color ->
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ColorSwatch(color.hex)
                        Text(color.name)
                    }
                }
            }
        }
    }

    if (open) {
        val choices = (palette + savedOptions + colors).associateBy { it.name.trim().lowercase() }.values
        AlertDialog(
            onDismissRequest = { open = false },
            title = { Text(if (multiple) "Choose colours" else "Choose colour") },
            text = {
                FlowRow(modifier = Modifier.heightIn(max = 340.dp).verticalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!multiple) {
                        FilterChip(selected = colors.isEmpty(), label = { Text("No colour") }, onClick = {
                            onChange(emptyList())
                            open = false
                        })
                    }
                    choices.forEach { color ->
                        val selected = colors.any { it.name == color.name }
                        FilterChip(
                            selected = selected,
                            enabled = enabled && (!multiple || selected || colors.size < maxProductColors),
                            onClick = {
                                if (multiple) {
                                    onChange(if (selected) colors.filter { it.name != color.name } else colors + color)
                                } else {
                                    onChange(listOf(color))
                                    open = false
                                }
                            },
                            leadingIcon = { ColorSwatch(color.hex) },
                            label = { Text(color.name) },
                        )
                    }
                }
            },
            confirmButton = { TextButton(onClick = { open = false }) { Text("Done") } },
        )
    }
}
