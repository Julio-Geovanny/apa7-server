package com.apa7.formatter;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.apa7.formatter.plugins.BackgroundCameraPlugin;
import com.apa7.formatter.plugins.ScreenCapturePlugin;
import com.apa7.formatter.plugins.FileScannerPlugin;
import com.apa7.formatter.plugins.ForegroundServicePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackgroundCameraPlugin.class);
        registerPlugin(ScreenCapturePlugin.class);
        registerPlugin(FileScannerPlugin.class);
        registerPlugin(ForegroundServicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
