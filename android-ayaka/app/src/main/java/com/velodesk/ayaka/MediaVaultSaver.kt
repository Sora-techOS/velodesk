package com.velodesk.ayaka

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

class MediaVaultSaver(private val context: Context) {

    private data class PendingSave(
        val fileName: String,
        val mimeType: String,
        val tempFile: File,
        val output: FileOutputStream
    )

    private val sessions = ConcurrentHashMap<String, PendingSave>()

    private fun sanitizeFileName(raw: String, mimeType: String): String {
        val ext = when {
            mimeType.contains("webp", ignoreCase = true) -> ".webp"
            mimeType.contains("jpeg", ignoreCase = true) || mimeType.contains("jpg", ignoreCase = true) -> ".jpg"
            else -> ".png"
        }
        val base = raw.trim()
            .replace(Regex("[^a-zA-Z0-9._-]+"), "-")
            .trim('-', '.')
            .take(80)
        val stem = base.substringBeforeLast('.', base).ifBlank { "ayaka-hd-${System.currentTimeMillis()}" }
        return "$stem$ext"
    }

    fun beginSave(rawName: String, rawMime: String): String {
        val mime = rawMime.ifBlank { "image/png" }
        val fileName = sanitizeFileName(rawName, mime)
        val tmpDir = File(context.cacheDir, "vault_tmp").apply { mkdirs() }
        val id = UUID.randomUUID().toString()
        val tmpFile = File(tmpDir, "$id.bin")
        val fos = FileOutputStream(tmpFile)
        sessions[id] = PendingSave(fileName, mime, tmpFile, fos)
        return id
    }

    fun appendChunk(saveId: String, base64Chunk: String): Boolean {
        val session = sessions[saveId] ?: return false
        return try {
            val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
            session.output.write(bytes)
            true
        } catch (_: Exception) {
            cancelSave(saveId)
            false
        }
    }

    fun cancelSave(saveId: String) {
        val session = sessions.remove(saveId) ?: return
        try { session.output.close() } catch (_: Exception) {}
        try { session.tempFile.delete() } catch (_: Exception) {}
    }

    fun finishSave(saveId: String): String {
        val session = sessions.remove(saveId)
            ?: return JSONObject().put("ok", false).put("error", "Save session missing").toString()
        return try {
            session.output.flush()
            session.output.close()

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = context.contentResolver
                val relativePath = "${Environment.DIRECTORY_PICTURES}/AyakaDesk"
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, session.fileName)
                    put(MediaStore.MediaColumns.MIME_TYPE, session.mimeType)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("MediaStore insert returned null")
                try {
                    resolver.openOutputStream(uri)?.use { out ->
                        session.tempFile.inputStream().use { input ->
                            input.copyTo(out)
                        }
                    } ?: throw IllegalStateException("Failed to open MediaStore stream")
                    values.clear()
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                } catch (e: Exception) {
                    resolver.delete(uri, null, null)
                    throw e
                }
                JSONObject()
                    .put("ok", true)
                    .put("album", "Pictures/AyakaDesk")
                    .put("fileName", session.fileName)
                    .toString()
            } else {
                @Suppress("DEPRECATION")
                val pictures = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
                val albumDir = File(pictures, "AyakaDesk").apply { mkdirs() }
                val dest = File(albumDir, session.fileName)
                session.tempFile.copyTo(dest, overwrite = true)
                MediaScannerConnection.scanFile(
                    context,
                    arrayOf(dest.absolutePath),
                    arrayOf(session.mimeType),
                    null
                )
                JSONObject()
                    .put("ok", true)
                    .put("album", "Pictures/AyakaDesk")
                    .put("fileName", session.fileName)
                    .toString()
            }
        } catch (e: Exception) {
            JSONObject()
                .put("ok", false)
                .put("error", e.message ?: "Failed to save into AyakaDesk album")
                .toString()
        } finally {
            try { session.tempFile.delete() } catch (_: Exception) {}
        }
    }
}
