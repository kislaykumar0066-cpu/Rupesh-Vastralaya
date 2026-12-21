plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.gms.google-services")
}

val merchantIcon = tasks.register<Copy>("prepareMerchantIcon") {
    from(rootProject.file("../Public/logo.png"))
    into(layout.buildDirectory.dir("generated/merchantIcon/drawable"))
    rename { "merchant_icon.png" }
}

android {
    sourceSets.getByName("main").res.srcDir(layout.buildDirectory.dir("generated/merchantIcon"))
    sourceSets.getByName("main").assets.srcDir(rootProject.file("../server/catalog-data"))
    namespace = "com.rupeshvastralaya.merchant"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "in.rupeshvastralaya.merchant"
        minSdk = 26
        targetSdk = 36
        versionCode = 6
        versionName = "2.1.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    val signingDirectory = providers.environmentVariable("RUPESH_ANDROID_SIGNING_DIRECTORY").orNull
    if (signingDirectory != null) {
        val directory = file(signingDirectory)
        val password = directory.resolve("signing-password.txt").readText().trim()
        val existingKey = signingConfigs.create("existingKey") {
            storeFile = directory.resolve("rupesh-merchant.p12")
            storeType = "PKCS12"
            keyAlias = "rupesh-merchant"
            storePassword = password
            keyPassword = password
        }
        buildTypes.getByName("release").signingConfig = existingKey
        buildTypes.getByName("debug").signingConfig = existingKey
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures.compose = true
}

tasks.named("preBuild") { dependsOn(merchantIcon) }

kotlin {
    compilerOptions.jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
}

dependencies {
    val compose = platform("androidx.compose:compose-bom:2025.10.00")
    implementation(compose)
    androidTestImplementation(compose)
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.navigation:navigation-compose:2.9.5")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation(platform("com.google.firebase:firebase-bom:34.5.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")

    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
