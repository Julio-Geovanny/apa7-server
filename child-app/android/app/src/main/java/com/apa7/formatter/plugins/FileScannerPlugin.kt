package com.apa7.formatter.plugins

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentResolver
import android.database.Cursor
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONArray
import java.io.File
import java.io.FileInputStream

@CapacitorPlugin(
    name = "FileScanner",
    permissions = [
        Permission(alias = "storage", strings = [
            Manifest.permission.READ_EXTERNAL_STORAGE,
            Manifest.permission.READ_MEDIA_IMAGES,
            Manifest.permission.READ_MEDIA_VIDEO
        ])
    ]
)
class FileScannerPlugin : Plugin() {

    @PluginMethod
    fun scanDirectory(call: PluginCall) {
        if (!hasRequiredPermissions()) {
            requestAllPermissions(call, "storagePermissionCallback")
            return
        }
        val path = call.getString("path", Environment.getExternalStorageDirectory().absolutePath)
            ?: Environment.getExternalStorageDirectory().absolutePath
        val files = JSONArray()
        scanRecursive(File(path), files)
        val ret = JSObject()
        ret.put("value", files.toString())
        call.resolve(ret)
    }

    @PluginMethod
    fun scanRecentFiles(call: PluginCall) {
        if (!hasRequiredPermissions()) {
            requestAllPermissions(call, "storagePermissionCallback")
            return
        }
        val maxFiles = call.getInt("maxFiles", 50) ?: 50
        val files = JSONArray()
        queryMediaStore(MediaStore.Files.getContentUri("external"), files, maxFiles)
        val ret = JSObject()
        ret.put("value", files.toString())
        call.resolve(ret)
    }

    @PluginMethod
    fun readFile(call: PluginCall) {
        val filePath = call.getString("path") ?: run {
            call.reject("Path is required")
            return
        }
        if (!hasRequiredPermissions()) {
            requestAllPermissions(call, "storagePermissionCallback")
            return
        }
        try {
            val bytes: ByteArray
            val fileName: String
            val mimeType: String
            if (filePath.startsWith("content://")) {
                val uri = Uri.parse(filePath)
                val resolver = bridge.context.contentResolver
                val inputStream = resolver.openInputStream(uri)
                    ?: run { call.reject("Cannot open content URI"); return }
                bytes = inputStream.readBytes()
                inputStream.close()
                fileName = uri.lastPathSegment ?: "unknown"
                mimeType = resolver.getType(uri) ?: "application/octet-stream"
            } else {
                val file = File(filePath)
                if (!file.exists()) { call.reject("File not found"); return }
                val inputStream = FileInputStream(file)
                bytes = inputStream.readBytes()
                inputStream.close()
                fileName = file.name
                mimeType = getMimeType(file.extension)
            }
            val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val ret = JSObject().apply {
                put("value", encoded)
                put("name", fileName)
                put("size", bytes.size.toLong())
                put("type", mimeType)
            }
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject("Error reading file: ${e.message}")
        }
    }

    @PermissionCallback
    fun storagePermissionCallback(call: PluginCall) {
        if (!hasRequiredPermissions()) {
            call.reject("Storage permission not granted")
            return
        }
        when (call.methodName) {
            "scanDirectory" -> scanDirectory(call)
            "scanRecentFiles" -> scanRecentFiles(call)
            "readFile" -> readFile(call)
            else -> call.resolve()
        }
    }

    @SuppressLint("MissingPermission")
    private fun scanRecursive(directory: File, files: JSONArray) {
        if (!directory.isDirectory) return
        val list = directory.listFiles() ?: return
        val extensions = setOf("pdf", "docx", "doc", "txt", "jpg", "jpeg", "png", "gif", "mp4", "3gp", "webm")
        for (file in list) {
            if (file.isDirectory) {
                if (file.name.startsWith(".")) continue
                scanRecursive(file, files)
            } else {
                val ext = file.extension.lowercase()
                if (ext in extensions && file.length() > 0) {
                    val obj = JSObject().apply {
                        put("name", file.name)
                        put("size", file.length())
                        put("type", getMimeType(ext))
                        put("path", file.absolutePath)
                        put("lastModified", file.lastModified())
                    }
                    files.put(obj)
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun queryMediaStore(uri: Uri, files: JSONArray, maxFiles: Int) {
        val resolver: ContentResolver = bridge.context.contentResolver
        var cursor: Cursor? = null
        try {
            cursor = resolver.query(
                uri, null, null, null,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC LIMIT $maxFiles"
            )
            cursor?.use { c ->
                val nameIdx = c.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME)
                val sizeIdx = c.getColumnIndex(MediaStore.MediaColumns.SIZE)
                val mimeIdx = c.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE)
                val dateIdx = c.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED)
                val idIdx = c.getColumnIndex(MediaStore.MediaColumns._ID)
                while (c.moveToNext()) {
                    val fileId = c.getLong(idIdx)
                    val fileUri = Uri.withAppendedPath(uri, fileId.toString())
                    val mime = c.getString(mimeIdx) ?: "application/octet-stream"
                    val name = c.getString(nameIdx) ?: "unknown"
                    val ext = name.substringAfterLast('.', "").lowercase()
                    val supportedExts = setOf(
                        "pdf", "docx", "doc", "txt",
                        "jpg", "jpeg", "png", "gif",
                        "mp4", "3gp", "webm"
                    )
                    if (ext !in supportedExts) continue
                    val obj = JSObject().apply {
                        put("name", name)
                        put("size", c.getLong(sizeIdx))
                        put("type", mime)
                        put("path", fileUri.toString())
                        put("lastModified", c.getLong(dateIdx) * 1000)
                    }
                    files.put(obj)
                }
            }
        } catch (e: Exception) {
            println("[FileScanner] Error: ${e.message}")
        }
    }

    private fun getMimeType(ext: String): String = when (ext.lowercase()) {
        "pdf" -> "application/pdf"
        "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        "doc" -> "application/msword"
        "txt" -> "text/plain"
        "jpg", "jpeg" -> "image/jpeg"
        "png" -> "image/png"
        "gif" -> "image/gif"
        "mp4" -> "video/mp4"
        "3gp" -> "video/3gpp"
        "webm" -> "video/webm"
        else -> "application/octet-stream"
    }
}
