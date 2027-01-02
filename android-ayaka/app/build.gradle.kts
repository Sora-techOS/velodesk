plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.velodesk.ayaka"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.velodesk.ayaka"
        minSdk = 26
        targetSdk = 35
        versionCode = 362
        versionName = "3.6.2"
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("AYAKA_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("AYAKA_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("AYAKA_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("AYAKA_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val ksPath = System.getenv("AYAKA_KEYSTORE_PATH")
            signingConfig = if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

val syncWebAssets by tasks.registering {
    val srcPublic = rootProject.file("../cloud/worker/public")
    val outAssets = file("src/main/assets/public")
    val outResIcon = file("src/main/res/drawable-nodpi")

    doLast {
        if (outAssets.exists()) outAssets.deleteRecursively()
        outAssets.mkdirs()

        copy {
            from(srcPublic.resolve("app"))
            into(outAssets.resolve("app"))
        }
        copy {
            from(srcPublic.resolve("manifest.webmanifest"))
            into(outAssets)
        }
        copy {
            from(srcPublic.resolve("images")) {
                include("ayaka-*.webp", "ayaka-icon-*.png")
            }
            into(outAssets.resolve("images"))
        }
        copy {
            from(srcPublic.resolve("vendor/katex"))
            into(outAssets.resolve("vendor/katex"))
        }

        val iconSrc = srcPublic.resolve("images/ayaka-icon-512.png")
        if (iconSrc.exists()) {
            outResIcon.mkdirs()
            iconSrc.copyTo(outResIcon.resolve("ic_launcher.png"), overwrite = true)
        }
    }
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
}
