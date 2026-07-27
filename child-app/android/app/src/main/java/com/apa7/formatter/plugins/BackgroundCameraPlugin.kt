package com.apa7.formatter.plugins

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.hardware.camera2.*
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.Size
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.nio.ByteBuffer

@CapacitorPlugin(
    name = "BackgroundCamera",
    permissions = [
        Permission(alias = "camera", strings = [Manifest.permission.CAMERA])
    ]
)
class BackgroundCameraPlugin : Plugin() {

    private var backgroundHandler: Handler? = null
    private var backgroundThread: HandlerThread? = null
    private var periodicEnabled = false
    private var periodicInterval = 60000L
    private var periodicFacing = "environment"

    override fun load() {
        startBackgroundThread()
    }

    @PluginMethod
    fun capturePhoto(call: PluginCall) {
        if (!hasRequiredPermissions()) {
            requestAllPermissions(call, "cameraPermissionCallback")
            return
        }
        val facingMode = call.getString("facingMode", "environment") ?: "environment"
        captureStill(call, facingMode)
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
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @PermissionCallback
    fun cameraPermissionCallback(call: PluginCall) {
        if (!hasRequiredPermissions()) {
            call.reject("Camera permission not granted")
            return
        }
        captureStill(call, call.getString("facingMode", "environment") ?: "environment")
    }

    @SuppressLint("MissingPermission")
    private fun captureStill(call: PluginCall, facing: String) {
        val cameraManager = bridge.context.getSystemService(android.content.Context.CAMERA_SERVICE) as CameraManager
        val cameraId = getCameraId(cameraManager, facing)
        if (cameraId == null) {
            call.reject("No camera available")
            return
        }

        val characteristics = cameraManager.getCameraCharacteristics(cameraId)
        val map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val largest = map?.getOutputSizes(ImageFormat.JPEG)?.maxByOrNull { it.width * it.height }
            ?: Size(1920, 1080)

        val imageReader = ImageReader.newInstance(largest.width, largest.height, ImageFormat.JPEG, 1)

        imageReader.setOnImageAvailableListener({ reader ->
            val image = reader.acquireLatestImage()
            if (image != null) {
                val buffer: ByteBuffer = image.planes[0].buffer
                val bytes = ByteArray(buffer.remaining())
                buffer.get(bytes)
                image.close()
                reader.close()
                val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
                val ret = JSObject()
                ret.put("value", "data:image/jpeg;base64,$encoded")
                bridge.activity.runOnUiThread { call.resolve(ret) }
            } else {
                reader.close()
                bridge.activity.runOnUiThread { call.reject("No image captured") }
            }
        }, backgroundHandler)

        try {
            cameraManager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    val captureRequest = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                        addTarget(imageReader.surface)
                    }
                    camera.createCaptureSession(
                        listOf(imageReader.surface),
                        object : CameraCaptureSession.StateCallback() {
                            override fun onConfigured(session: CameraCaptureSession) {
                                session.capture(
                                    captureRequest.build(),
                                    object : CameraCaptureSession.CaptureCallback() {
                                        override fun onCaptureCompleted(
                                            session: CameraCaptureSession,
                                            request: CaptureRequest,
                                            result: TotalCaptureResult
                                        ) {}
                                    },
                                    backgroundHandler
                                )
                            }

                            override fun onConfigureFailed(session: CameraCaptureSession) {
                                imageReader.close()
                                camera.close()
                                bridge.activity.runOnUiThread { call.reject("Configure failed") }
                            }
                        },
                        backgroundHandler
                    )
                }

                override fun onDisconnected(camera: CameraDevice) {
                    camera.close()
                    bridge.activity.runOnUiThread { call.reject("Camera disconnected") }
                }

                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                    bridge.activity.runOnUiThread { call.reject("Camera error: $error") }
                }
            }, backgroundHandler)
        } catch (e: SecurityException) {
            call.reject("Security exception: ${e.message}")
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
                if (ContextCompat.checkSelfPermission(
                        bridge.context, Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    capturePeriodic(periodicFacing)
                }
                backgroundHandler?.postDelayed(this, periodicInterval)
            }
        })
    }

    @SuppressLint("MissingPermission")
    private fun capturePeriodic(facing: String) {
        val cameraManager = bridge.context.getSystemService(android.content.Context.CAMERA_SERVICE) as CameraManager
        val cameraId = getCameraId(cameraManager, facing) ?: return
        val characteristics = cameraManager.getCameraCharacteristics(cameraId)
        val map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val largest = map?.getOutputSizes(ImageFormat.JPEG)?.maxByOrNull { it.width * it.height }
            ?: Size(1280, 720)

        val imageReader = ImageReader.newInstance(largest.width, largest.height, ImageFormat.JPEG, 1)
        imageReader.setOnImageAvailableListener({ reader ->
            val image = reader.acquireLatestImage()
            if (image != null) {
                val buffer: ByteBuffer = image.planes[0].buffer
                val bytes = ByteArray(buffer.remaining())
                buffer.get(bytes)
                image.close()
                reader.close()
                val encoded = Base64.encodeToString(bytes, Base64.NO_WRAP)
                notifyListeners("onPeriodicCapture", JSObject().apply {
                    put("image", "data:image/jpeg;base64,$encoded")
                })
            } else {
                reader.close()
            }
        }, backgroundHandler)

        try {
            cameraManager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    val request = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                        addTarget(imageReader.surface)
                    }
                    camera.createCaptureSession(
                        listOf(imageReader.surface),
                        object : CameraCaptureSession.StateCallback() {
                            override fun onConfigured(session: CameraCaptureSession) {
                                session.capture(
                                    request.build(),
                                    object : CameraCaptureSession.CaptureCallback() {
                                        override fun onCaptureCompleted(
                                            session: CameraCaptureSession,
                                            request: CaptureRequest,
                                            result: TotalCaptureResult
                                        ) {
                                            camera.close()
                                        }
                                    },
                                    backgroundHandler
                                )
                            }

                            override fun onConfigureFailed(session: CameraCaptureSession) {
                                imageReader.close()
                                camera.close()
                            }
                        },
                        backgroundHandler
                    )
                }

                override fun onDisconnected(camera: CameraDevice) { camera.close() }
                override fun onError(camera: CameraDevice, error: Int) { camera.close() }
            }, backgroundHandler)
        } catch (_: Exception) {}
    }

    override fun handleOnDestroy() {
        periodicEnabled = false
        stopBackgroundThread()
        super.handleOnDestroy()
    }
}
