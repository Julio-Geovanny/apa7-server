package com.apa7.formatter.plugins

import android.app.Activity
import android.content.Context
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
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

@CapacitorPlugin(name = "ScreenCapture")
class ScreenCapturePlugin : Plugin() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var backgroundHandler: Handler? = null
    private var backgroundThread: HandlerThread? = null

    override fun load() {
        startBackgroundThread()
    }

    @PluginMethod
    fun startCapture(call: PluginCall) {
        val projectionManager = bridge.context.getSystemService(
            Context.MEDIA_PROJECTION_SERVICE
        ) as MediaProjectionManager
        val intent = projectionManager.createScreenCaptureIntent()
        startActivityForResult(call, intent, "screenCaptureResult")
    }

    @PluginMethod
    fun captureFrame(call: PluginCall) {
        val reader = imageReader
        if (reader == null) {
            call.reject("Screen capture not started")
            return
        }

        val image = reader.acquireLatestImage()
        if (image != null) {
            val planes = image.planes
            val buffer: ByteBuffer = planes[0].buffer
            val pixels = ByteArray(buffer.remaining())
            buffer.get(pixels)
            val width = image.width
            val height = image.height
            image.close()

            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            bitmap.copyPixelsFromBuffer(ByteBuffer.wrap(pixels))
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 50, stream)
            val encoded = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            val ret = JSObject()
            ret.put("value", "data:image/jpeg;base64,$encoded")
            call.resolve(ret)
        } else {
            val ret = JSObject()
            ret.put("value", null)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun stopCapture(call: PluginCall) {
        releaseResources()
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @ActivityCallback
    fun screenCaptureResult(call: PluginCall, result: ActivityResult) {
        if (result.resultCode != Activity.RESULT_OK) {
            call.reject("Screen capture permission denied")
            return
        }

        val data = result.data
        if (data == null) {
            call.reject("No data from screen capture")
            return
        }

        val projectionManager = bridge.context.getSystemService(
            Context.MEDIA_PROJECTION_SERVICE
        ) as MediaProjectionManager
        mediaProjection = projectionManager.getMediaProjection(result.resultCode, data)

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

        backgroundHandler?.postDelayed({
            val ret = JSObject()
            ret.put("value", true)
            call.resolve(ret)
        }, 500)
    }

    private fun releaseResources() {
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.close()
        imageReader = null
        mediaProjection?.stop()
        mediaProjection = null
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
        releaseResources()
        stopBackgroundThread()
        super.handleOnDestroy()
    }
}
