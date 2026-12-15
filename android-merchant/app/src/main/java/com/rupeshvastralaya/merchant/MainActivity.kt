package com.rupeshvastralaya.merchant

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val factory = viewModelFactory {
            initializer { MerchantViewModel(FirebaseMerchantGateway(applicationContext)) }
        }
        setContent {
            RupeshTheme {
                val model: MerchantViewModel = viewModel(factory = factory)
                MerchantApp(model)
            }
        }
    }
}
