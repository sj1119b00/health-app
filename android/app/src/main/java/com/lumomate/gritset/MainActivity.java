package com.lumomate.gritset;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestOverlayPlugin.class);
        registerPlugin(LocalBackupPlugin.class);
        registerPlugin(ChatGPTPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
