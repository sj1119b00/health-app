package com.lumomate.fitmate;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RestOverlayPlugin.class);
        registerPlugin(LocalBackupPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
