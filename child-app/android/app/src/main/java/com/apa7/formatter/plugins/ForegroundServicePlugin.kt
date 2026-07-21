package com.apa7.formatter.plugins

import android.content.Intent
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "ForegroundService")
class ForegroundServicePlugin : Plugin() {

    @PluginMethod
    fun start(call: PluginCall) {
        val intent = Intent(bridge.context, ForegroundService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            bridge.context.startForegroundService(intent)
        } else {
            @Suppress("DEPRECATION")
            bridge.context.startService(intent)
        }
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @PluginMethod
    fun update(call: PluginCall) {
        val intent = Intent(bridge.context, ForegroundService::class.java)
        bridge.context.startService(intent)
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val intent = Intent(bridge.context, ForegroundService::class.java).apply {
            action = ForegroundService.ACTION_STOP
        }
        bridge.context.startService(intent)
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }

    @PluginMethod
    fun isRunning(call: PluginCall) {
        val ret = JSObject()
        ret.put("value", true)
        call.resolve(ret)
    }
}
