package com.apa7.formatter.plugins

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.ByteArrayOutputStream

@CapacitorPlugin(name = "ScreenCapture")
class ScreenCapturePlugin : Plugin() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var backgroundHandler: Handler? = null
    private var backgroundThread: HandlerThread? = null
    private var captureCallback: ((ByteArray) -> Unit)? = null

    companion object {
        private const val REQUEST_CODE_SCREEN_CAPTURE = 1001
    }

    override fun load() {
        startBackgroundThread()
    }

    @PluginMethod
    fun startCapture(call: PluginCall) {
        val projectionManager = bridge.context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val intent = projectionManager.createScreenCaptureIntent()
        startActivityForResult(call, intent, REQUEST_CODE_SCREEN_CAPTURE)
    }

    @PluginMethod
    fun captureFrame(call: PluginCall) {
        if (imageReader == null) {
            call.reject("Screen capture not started")
            return
        }
        captureCallback = { bytes ->
            val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val ret = JSObject()
            ret.put("value", "data:image/jpeg;base64,$encoded")
            call.resolve(ret)
        }

        @Suppress("DEPRECATION")
        imageReader?.setOnImageAvailableListener({ reader ->
            val image = reader.acquireLatestImage()
            if (image != null) {
                val planes = image.planes
                val buffer = planes[0].buffer
                val pixels = ByteArray(buffer.remaining())
                buffer.get(pixels)
                val bitmap = Bitmap.createBitmap(image.width, image.height, Bitmap.Config.ARGB_8888)
                bitmap.copyPixelsFromBuffer(java.nio.ByteBuffer.wrap(pixels))
                image.close()
                val stream = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 50, stream)
                captureCallback?.invoke(stream.toByteArray())
                captureCallback = null
            }
        }, backgroundHandler)
    }

    @PluginMethod
    fun stopCapture(call: PluginCall) {
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.close()
        imageReader = null
        mediaProjection?.stop()
        mediaProjection = null
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    override fun handleOnActivityResult(requestCode: Int, resultCode: Int, data: Intent) {
        super.handleOnActivityResult(requestCode, resultCode, data)

        val savedCall = getSavedCall()
        if (savedCall == null) return
        if (resultCode != Activity.RESULT_OK) {
            savedCall.reject("Screen capture permission denied")
            return
        }

        val projectionManager = bridge.context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjection = projectionManager.getMediaProjection(resultCode, data)

        val metrics = DisplayMetrics()
        val wm = bridge.context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        wm.defaultDisplay.getRealMetrics(metrics)

        val width = metrics.widthPixels
        val height = metrics.heightPixels
        val density = metrics.densityDpi

        imageReader = ImageReader.newInstance(width, height, android.graphics.PixelFormat.RGBA_8888, 2)

        virtualDisplay = mediaProjection?.createVirtualDisplay(
            "ScreenCapture",
            width, height, density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader?.surface,
            null,
            backgroundHandler
        )

        val ret = JSObject()
        ret.put("value", true)
        savedCall.resolve(ret)
    }

    private fun startBackgroundThread() {
        backgroundThread = HandlerThread("ScreenCaptureBackground").apply { start() }
        backgroundHandler = Handler(backgroundThread!!.looper)
    }

    private fun stopBackgroundThread() {
        backgroundThread?.quitSafely()
        backgroundThread = null
        backgroundHandler = null
    }

    override fun handleOnDestroy() {
        virtualDisplay?.release()
        imageReader?.close()
        mediaProjection?.stop()
        stopBackgroundThread()
        super.handleOnDestroy()
    }
}
