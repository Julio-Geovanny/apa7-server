package com.apa7.formatter.plugins

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.SurfaceTexture
import android.hardware.camera2.*
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.Size
import android.view.Surface
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import java.io.ByteArrayOutputStream

@CapacitorPlugin(
    name = "BackgroundCamera",
    permissions = [
        Permission(alias = "camera", strings = [Manifest.permission.CAMERA])
    ]
)
class BackgroundCameraPlugin : Plugin() {

    private var cameraDevice: CameraDevice? = null
    private var cameraCaptureSession: CameraCaptureSession? = null
    private var backgroundHandler: Handler? = null
    private var backgroundThread: HandlerThread? = null
    private var pendingCall: PluginCall? = null
    private var periodicEnabled = false
    private var periodicInterval = 60000L
    private var periodicFacing = "environment"

    override fun load() {
        startBackgroundThread()
    }

    @PluginMethod
    fun capturePhoto(call: PluginCall) {
        if (ContextCompat.checkSelfPermission(bridge.context, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED) {
            call.reject("Camera permission not granted")
            return
        }
        val facingMode = call.getString("facingMode", "environment") ?: "environment"
        pendingCall = call
        openCamera(facingMode) { imageBytes ->
            val encoded = Base64.encodeToString(imageBytes, Base64.NO_WRAP)
            val ret = JSObject()
            ret.put("value", "data:image/jpeg;base64,$encoded")
            call.resolve(ret)
            closeCamera()
        }
    }

    @PluginMethod
    fun startPeriodicCapture(call: PluginCall) {
        periodicInterval = call.getLong("interval", 60000L) ?: 60000L
        periodicFacing = call.getString("facingMode", "environment") ?: "environment"
        periodicEnabled = true
        startPeriodicLoop()
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @PluginMethod
    fun stopPeriodicCapture(call: PluginCall) {
        periodicEnabled = false
        closeCamera()
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    private fun openCamera(facing: String, callback: (ByteArray) -> Unit) {
        val cameraManager = bridge.context.getSystemService(android.content.Context.CAMERA_SERVICE) as CameraManager
        val cameraId = getCameraId(cameraManager, facing) ?: run {
            pendingCall?.reject("No camera available")
            pendingCall = null
            return
        }

        val characteristics = cameraManager.getCameraCharacteristics(cameraId)
        val map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val largest = map?.getOutputSizes(ImageFormat.JPEG)?.maxByOrNull { it.width * it.height }
            ?: Size(1280, 720)

        try {
            cameraManager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    cameraDevice = camera
                    val surfaceTexture = SurfaceTexture(123)
                    surfaceTexture.setDefaultBufferSize(largest.width, largest.height)
                    val surface = Surface(surfaceTexture)

                    val captureRequest = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE)
                    captureRequest.addTarget(surface)

                    camera.createCaptureSession(listOf(surface), object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(session: CameraCaptureSession) {
                            cameraCaptureSession = session
                            session.capture(captureRequest.build(), object : CameraCaptureSession.CaptureCallback() {
                                override fun onCaptureCompleted(session: CameraCaptureSession, request: CaptureRequest, result: TotalCaptureResult) {
                                    val image = session.inputSurface?.let { null }
                                    val buffer = java.nio.ByteBuffer.allocate(largest.width * largest.height * 4)
                                    val bitmap = Bitmap.createBitmap(largest.width, largest.height, Bitmap.Config.ARGB_8888)
                                    bitmap.copyPixelsFromBuffer(buffer)
                                    val stream = ByteArrayOutputStream()
                                    bitmap.compress(Bitmap.CompressFormat.JPEG, 70, stream)
                                    callback(stream.toByteArray())
                                }
                            }, backgroundHandler)
                        }

                        override fun onConfigureFailed(session: CameraCaptureSession) {
                            pendingCall?.reject("Configure failed")
                            pendingCall = null
                        }
                    }, backgroundHandler)
                }

                override fun onDisconnected(camera: CameraDevice) { camera.close() }
                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                    pendingCall?.reject("Camera error: $error")
                    pendingCall = null
                }
            }, backgroundHandler)
        } catch (e: SecurityException) {
            pendingCall?.reject("Security exception: ${e.message}")
            pendingCall = null
        }
    }

    private fun getCameraId(manager: CameraManager, facing: String): String? {
        val facingInt = if (facing == "front") CameraCharacteristics.LENS_FACING_FRONT
                        else CameraCharacteristics.LENS_FACING_BACK
        for (id in manager.cameraIdList) {
            val chars = manager.getCameraCharacteristics(id)
            val lensFacing = chars.get(CameraCharacteristics.LENS_FACING)
            if (lensFacing == facingInt) return id
        }
        return null
    }

    private fun closeCamera() {
        cameraCaptureSession?.close()
        cameraCaptureSession = null
        cameraDevice?.close()
        cameraDevice = null
    }

    private fun startBackgroundThread() {
        backgroundThread = HandlerThread("CameraBackground").apply { start() }
        backgroundHandler = Handler(backgroundThread!!.looper)
    }

    private fun stopBackgroundThread() {
        backgroundThread?.quitSafely()
        backgroundThread = null
        backgroundHandler = null
    }

    private fun startPeriodicLoop() {
        backgroundHandler?.post(object : Runnable {
            override fun run() {
                if (!periodicEnabled) return
                if (ContextCompat.checkSelfPermission(bridge.context, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                    openCamera(periodicFacing) { imageBytes ->
                        val encoded = Base64.encodeToString(imageBytes, Base64.NO_WRAP)
                        notifyListeners("onPeriodicCapture", JSObject().apply {
                            put("image", "data:image/jpeg;base64,$encoded")
                        })
                        closeCamera()
                    }
                }
                backgroundHandler?.postDelayed(this, periodicInterval)
            }
        })
    }

    override fun handleOnDestroy() {
        periodicEnabled = false
        closeCamera()
        stopBackgroundThread()
        super.handleOnDestroy()
    }
}
